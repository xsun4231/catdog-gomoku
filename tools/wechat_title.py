import os
import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
S = 4
STEP = 131
SHIFT = STEP * 2
GX, GY = 137, 50
W0 = 13

MENG = [
    [(8, 19), (112, 19)], [(38, 6), (38, 32)], [(82, 6), (82, 32)],
    [(12, 51), (48, 51), (48, 106), (12, 106), (12, 51)], [(12, 78), (48, 78)],
    [(72, 51), (109, 51), (109, 104), (105, 112), (95, 113)],
    [(72, 51), (72, 88), (69, 102), (61, 114)], [(72, 71), (109, 71)], [(72, 91), (109, 91)],
]
CHONG = [
    [(60, 4), (60, 18)], [(11, 36), (11, 19), (109, 19), (109, 36)],
    [(12, 56), (108, 56)], [(44, 40), (43, 68), (37, 88), (27, 102), (13, 113)],
    [(67, 56), (67, 104), (73, 112), (102, 112), (109, 106), (109, 99)],
    [(101, 74), (86, 86), (56, 94)], [(80, 36), (92, 40)],
]


def dilate(m, r):
    a = Image.fromarray((m * 255).astype('uint8')).resize((m.shape[1] // S, m.shape[0] // S), Image.BOX)
    pad = np.asarray(a) > 127
    out = Image.new('L', (m.shape[1], m.shape[0]), 0)
    d = ImageDraw.Draw(out)
    edge = pad & ~(np.roll(pad, 1, 0) & np.roll(pad, -1, 0) & np.roll(pad, 1, 1) & np.roll(pad, -1, 1))
    ys, xs = np.nonzero(edge)
    for y, x in zip(ys, xs):
        cx, cy = (x + 0.5) * S, (y + 0.5) * S
        d.ellipse((cx - r * S, cy - r * S, cx + r * S, cy + r * S), fill=255)
    return (np.asarray(out) > 127) | m


def strokes(size, ox, glyph, width, dx=0, dy=0):
    im = Image.new('L', size, 0)
    d = ImageDraw.Draw(im)
    r = width * S / 2
    for line in glyph:
        p = [((ox + x + dx) * S, (GY + y + dy) * S) for x, y in line]
        d.line(p, fill=255, width=round(width * S))
        for x, y in p:
            d.ellipse((x - r, y - r, x + r, y + r), fill=255)
    return np.asarray(im) > 127


src = Image.open(os.path.join(ROOT, 'art', 'title.png')).convert('RGBA')
w, h = src.size
W = w + SHIFT
size = (W * S, h * S)
px = np.asarray(src).astype(int)
yy, xx = np.mgrid[0:h, 0:w]

paws = (((xx - 127.5) / 15.5) ** 2 + ((yy - 110) / 15.5) ** 2 <= 1) | (((xx - 118) / 20.5) ** 2 + ((yy - 161) / 16) ** 2 <= 1)
cat = np.asarray(src).copy()
cat[~((xx < 124) | paws)] = 0
brown = (px[..., 3] > 128) & (px[..., 0] < 250) & (px[..., 0] - px[..., 2] > 30) & (xx >= 136) & (xx < 262) & (yy > 44) & (yy < 174) & ~paws
rest = np.asarray(src).copy()
rest[(xx < 150) & ~brown] = 0

big = Image.new('RGBA', size, (0, 0, 0, 0))
outline = strokes(size, GX, MENG, W0 + 5) | strokes(size, GX + STEP, CHONG, W0 + 5)
fill = strokes(size, GX, MENG, W0) | strokes(size, GX + STEP, CHONG, W0)
inner = strokes(size, GX, MENG, W0 - 3.4, 0.9, 1.1) | strokes(size, GX + STEP, CHONG, W0 - 3.4, 0.9, 1.1)
old = np.zeros((h, W), bool)
old[:, SHIFT:] = brown
old = np.asarray(Image.fromarray((old * 255).astype('uint8')).resize(size, Image.BICUBIC)) > 127
plate = dilate(outline | old, 11)
body = Image.fromarray((plate * 255).astype('uint8'))
d = ImageDraw.Draw(body)
d.rounded_rectangle(((GX - 2) * S, (GY + 6) * S, (SHIFT + 200) * S, (GY + 116) * S), 8 * S, fill=255)
d.rounded_rectangle((112 * S, 74 * S, (GX + 20) * S, 168 * S), 8 * S, fill=255)
plate = np.asarray(body) > 127
tan = dilate(plate, 2)
low = np.zeros_like(tan)
low[7 * S:] = tan[:-7 * S]


def paint(mask, color):
    a = Image.fromarray((mask * 255).astype('uint8'))
    layer = color if isinstance(color, Image.Image) else Image.new('RGBA', size, color + (255,))
    big.paste(layer, (0, 0), a)


def ramp(top, bottom):
    t = np.clip((np.arange(size[1]) / S - GY) / 122, 0, 1)[:, None]
    c = np.array(top) * (1 - t) + np.array(bottom) * t
    a = np.concatenate([c, np.full((size[1], 1), 255)], 1).astype('uint8')
    return Image.fromarray(np.repeat(a[:, None], size[0], 1), 'RGBA')


paint(tan | low, (214, 170, 118))
paint(plate, (252, 252, 250))
paint(outline, (101, 63, 45))
paint(fill, ramp((214, 160, 118), (163, 112, 84)))
paint(inner, ramp((200, 141, 100), (139, 90, 66)))
out = big.resize((W, h), Image.LANCZOS)
out.alpha_composite(Image.fromarray(rest), (SHIFT, 0))
out.alpha_composite(Image.fromarray(cat), (0, 0))

dst = os.path.join(ROOT, 'art-wechat')
os.makedirs(dst, exist_ok=True)
out.quantize(256, method=Image.FASTOCTREE).save(os.path.join(dst, 'title.png'), optimize=True)
print(out.size, os.path.getsize(os.path.join(dst, 'title.png')))
