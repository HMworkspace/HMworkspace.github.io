#!/usr/bin/env python3
"""Generate PWA icons (pure stdlib PNG writer — no dependencies)."""
import zlib, struct, math, os

def write_png(path, w, h, px):
    px = [max(0, min(255, int(v))) for v in px]
    raw = b''.join(b'\x00' + bytes(px[y * w * 4:(y + 1) * w * 4]) for y in range(h))
    def chunk(tag, data):
        c = struct.pack('>I', len(data)) + tag + data
        return c + struct.pack('>I', zlib.crc32(tag + data) & 0xffffffff)
    png = b'\x89PNG\r\n\x1a\n'
    png += chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0))
    png += chunk(b'IDAT', zlib.compress(raw, 9))
    png += chunk(b'IEND', b'')
    open(path, 'wb').write(png)

def lerp(a, b, t):
    return a + (b - a) * t

def blend(dst, i, r, g, b, a):
    if a <= 0:
        return
    dr, dg, db, da = dst[i], dst[i+1], dst[i+2], dst[i+3]
    na = a + da * (1 - a)
    if na <= 0:
        dst[i:i+4] = [0, 0, 0, 0]
        return
    dst[i]   = int((r * a + dr * da * (1 - a)) / na)
    dst[i+1] = int((g * a + dg * da * (1 - a)) / na)
    dst[i+2] = int((b * a + db * da * (1 - a)) / na)
    dst[i+3] = int(na * 255)

def rounded_rect(px, w, h, x0, y0, x1, y1, rad, color):
    r, g, b, a = color
    for y in range(max(0, int(y0)), min(h, int(y1))):
        for x in range(max(0, int(x0)), min(w, int(x1))):
            cx = min(max(x + 0.5, x0 + rad), x1 - rad)
            cy = min(max(y + 0.5, y0 + rad), y1 - rad)
            d = math.hypot(x + 0.5 - cx, y + 0.5 - cy)
            cov = min(1.0, max(0.0, rad - d + 0.5))
            if cov > 0:
                blend(px, (y * w + x) * 4, r, g, b, cov * a)

def circle(px, w, h, cx, cy, rad, color, soft=1.0):
    r, g, b, a = color
    for y in range(max(0, int(cy - rad - 2)), min(h, int(cy + rad + 2))):
        for x in range(max(0, int(cx - rad - 2)), min(w, int(cx + rad + 2))):
            d = math.hypot(x + 0.5 - cx, y + 0.5 - cy)
            cov = min(1.0, max(0.0, (rad - d) / soft + 0.5))
            if cov > 0:
                blend(px, (y * w + x) * 4, r, g, b, cov * a)

def line(px, w, h, x0, y0, x1, y1, thick, color):
    r, g, b, a = color
    steps = int(math.hypot(x1 - x0, y1 - y0) * 2) + 1
    for i in range(steps):
        t = i / steps
        circle(px, w, h, lerp(x0, x1, t), lerp(y0, y1, t), thick / 2, (r, g, b, a), soft=1.2)

def make(size, maskable=False):
    SS = 2
    W = H = size * SS
    px = [0] * (W * H * 4)
    # backdrop
    bg = (11, 20, 26, 255)
    if maskable:
        rounded_rect(px, W, H, 0, 0, W, H, 0, (0, 168, 132, 255))
        bg = (0, 132, 105, 255)
    rounded_rect(px, W, H, 0, 0, W, H, size * SS * (0.22 if not maskable else 0), bg)

    # radial accent glow
    cx, cy = W * 0.5, H * 0.5
    rad = W * (0.30 if maskable else 0.34)
    for y in range(H):
        for x in range(W):
            d = math.hypot(x - cx, y - cy)
            if d < rad:
                t = 1 - d / rad
                blend(px, (y * W + x) * 4, 0, int(168 + 40 * t), int(132 + 60 * t), min(1.0, t * 1.5))
    # chat bubble
    bw, bh = W * 0.50, H * 0.40
    bx0, by0 = cx - bw / 2, cy - bh / 2 - H * 0.02
    rounded_rect(px, W, H, bx0, by0, bx0 + bw, by0 + bh, bw * 0.24, (255, 255, 255, 255))
    # bubble tail
    for i in range(int(bh * 0.30)):
        yy = by0 + bh - i
        ww = (bh * 0.30 - i) * 0.9
        for xx in range(int(bx0 + bw * 0.16), int(bx0 + bw * 0.16 + ww)):
            if 0 <= xx < W and 0 <= yy < H:
                blend(px, (int(yy) * W + xx) * 4, 255, 255, 255, 255)
    # three dots
    for k in (-1, 0, 1):
        circle(px, W, H, cx + k * bw * 0.245, by0 + bh * 0.52, bw * 0.075, (0, 132, 105, 255))
    # sparkle (AI accent) top-right
    sx, sy = bx0 + bw * 1.02, by0 - bh * 0.22
    line(px, W, H, sx - W * 0.055, sy, sx + W * 0.055, sy, W * 0.022, (255, 214, 102, 255))
    line(px, W, H, sx, sy - W * 0.055, sx, sy + W * 0.055, W * 0.022, (255, 214, 102, 255))

    # downsample
    out = [0] * (size * size * 4)
    for y in range(size):
        for x in range(size):
            r = g = b = a = 0.0
            for dy in range(SS):
                for dx in range(SS):
                    i = ((y * SS + dy) * W + (x * SS + dx)) * 4
                    r += px[i]; g += px[i+1]; b += px[i+2]; a += px[i+3]
            n = SS * SS
            j = (y * size + x) * 4
            out[j:j+4] = [int(r / n), int(g / n), int(b / n), int(a / n)]
    return out

os.makedirs('icons', exist_ok=True)
for sz, mask in ((192, False), (512, False), (512, True)):
    name = f'icons/icon-{sz}.png' if not mask else f'icons/icon-maskable-{sz}.png'
    write_png(name, sz, sz, make(sz, mask))
    print('wrote', name)
