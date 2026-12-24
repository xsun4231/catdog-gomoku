import json, os, sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

import cut_heads

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'imgs')
OUT = os.path.join(ROOT, 'art')
G = 'Gemini_Generated_Image_%s.jpeg'

PETS = {
    'cat1': '5cef5244c96f7612', 'cat2': 'ea41ffb3d5f49d7a', 'cat3': '42312b2b2445edf7', 'cat4': '5883fc173951ab23', 'cat5': 'c90fcd9c429072f1',
    'dog1': '8f6abeb65c051536', 'dog2': '12e8cb20f2a60d7b', 'dog3': '6aaf1470f65573fb', 'dog4': '5169b7ca6e0149c1', 'dog5': 'ef5c1426de8fef0d',
}
KEYED = {
    'title': ('f31c4e4c9a2cc498', 900), 'head_cat': ('d952cfe41b3e24ac', 200), 'head_dog': ('ac8f728b18a8361e', 200),
    'win_cat': ('5d0e1fef4a8ddbf3', 440), 'win_dog': ('b868c35b9dcb0875', 440), 'win_draw': ('ae0ae1308d4e92c4', 440),
    'card': ('ea75867ef3e9c6c4', 480),
}


def load(h):
    return np.asarray(Image.open(os.path.join(SRC, G % h)).convert('RGB')).astype(np.float32)


def key(a, magenta=False):
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    if magenta:
        d = np.minimum(r, b) - g
        alpha = 1 - np.clip((d - 60) / 110, 0, 1)
        ex = np.clip(d - 12, 0, None)
        out = a.copy()
        out[..., 0] = r - ex
        out[..., 2] = b - ex
    else:
        d = g - np.maximum(r, b)
        alpha = 1 - np.clip((d - 50) / 120, 0, 1)
        out = a.copy()
        out[..., 1] = np.minimum(g, np.maximum(r, b) + 12)
    alpha = np.where(alpha < 0.06, 0, alpha)
    rgba = np.dstack([np.clip(out, 0, 255), alpha * 255]).astype(np.uint8)
    return Image.fromarray(rgba, 'RGBA')


def trim(im, pad=4):
    bb = im.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox()
    x0, y0, x1, y1 = bb
    return im.crop((max(0, x0 - pad), max(0, y0 - pad), min(im.width, x1 + pad), min(im.height, y1 + pad)))


def fit(im, w=None, h=None):
    if w and im.width > w:
        im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    if h and im.height > h:
        im = im.resize((round(im.width * h / im.height), h), Image.LANCZOS)
    return im


def save_png(im, name):
    im = im.quantize(256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.FLOYDSTEINBERG)
    im.save(os.path.join(OUT, name + '.png'), optimize=True)


def grid(im, cols, rows):
    cw, ch = im.width / cols, im.height / rows
    return [[im.crop((round(i * cw), round(j * ch), round((i + 1) * cw), round((j + 1) * ch))) for i in range(cols)] for j in range(rows)]


def punch(im):
    a = np.asarray(im).astype(np.int32)
    r, g, b, al = a[..., 0], a[..., 1], a[..., 2], a[..., 3]
    face = (al > 200) & (g > r + 8) & (g > b + 30) & (g > 150)
    m = Image.fromarray((face * 255).astype(np.uint8))
    m = m.filter(ImageFilter.MinFilter(5)).filter(ImageFilter.MaxFilter(5))
    w, h = m.size
    ImageDraw.floodfill(m, (w // 2, h // 2), 128)
    reg = np.asarray(m) == 128
    reg_img = Image.fromarray((reg * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.MinFilter(9))
    hole = np.asarray(reg_img.filter(ImageFilter.MinFilter(9))) > 128
    soft = np.asarray(Image.fromarray((hole * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(2))).astype(np.float32) / 255
    a2 = a.copy()
    a2[..., 3] = (al * (1 - soft)).astype(np.int32)
    rows = np.where(hole.any(1))[0]
    y0, y1 = int(rows[0]), int(rows[-1])
    L, R = [], []
    for y in list(range(y0, y1, 24)) + [y1]:
        xs = np.where(hole[y])[0]
        L.append([int(xs[0]) - 1, y])
        R.append([int(xs[-1]) + 1, y])
    poly = L + R[::-1]
    best = None
    lo = np.array([np.where(hole[y])[0][0] if hole[y].any() else 10**6 for y in range(h)])
    hi = np.array([np.where(hole[y])[0][-1] if hole[y].any() else -1 for y in range(h)])
    for ya in range(y0, y1, 2):
        for yb in range(ya + 40, y1 + 1, 2):
            l, rr = lo[ya:yb + 1].max(), hi[ya:yb + 1].min()
            if rr - l <= 0:
                break
            ar = (rr - l) * (yb - ya)
            if not best or ar > best[0]:
                best = (ar, int(l), int(ya), int(rr), int(yb))
    out = Image.fromarray(np.clip(a2, 0, 255).astype(np.uint8), 'RGBA')
    return out, {'poly': poly, 'rect': list(best[1:])}


def pet_head(item):
    # 原图是趴着的整只，棋子只用头
    name, h = item
    head, (left, right) = cut_heads.cut(name, trim(key(load(h)), 0))
    box = trim(head)
    save_png(fit(box, w=300, h=300), name)
    return name, fit(box, w=300, h=300).size, round((right - left) / box.width, 3)


def main():
    os.makedirs(OUT, exist_ok=True)
    meta = {}
    with ProcessPoolExecutor(4) as pool:
        for name, size, face in pool.map(pet_head, PETS.items()):
            meta[name] = list(size)
            meta[name + '_face'] = face  # 不算胡须的脸宽占图宽的比例，填进 game-core.js 的 PET_FACE
    for name, (h, w) in KEYED.items():
        im = fit(trim(key(load(h))), w=w)
        save_png(im, name)
        meta[name] = [im.width, im.height]
    frame = fit(trim(key(load('6d45cc47255b09cc'), magenta=True), 0), w=720)
    frame, hole = punch(frame)
    save_png(frame, 'frame')
    meta['frame'] = [frame.width, frame.height]
    meta['frame_hole'] = hole
    icons = grid(key(load('15ee1bcd63997f9e')), 2, 2)
    for n, cell in zip(['back', 'sound', 'muted', 'restart'], [icons[0][0], icons[0][1], icons[1][0], icons[1][1]]):
        im = fit(trim(cell), w=128)
        save_png(im, 'icon_' + n)
        meta['icon_' + n] = [im.width, im.height]
    fx = grid(key(load('6ad4125d1a3059f3')), 4, 4)
    names = ['ring', 'sparkle', 'star', 'twinkle', 'heart1', 'heart2', 'heart3', 'heart4', 'conf1', 'conf2', 'conf3', 'conf4', 'conf5', 'ring2', 'trail', 'zz']
    for k, n in enumerate(names):
        im = fit(trim(fx[k // 4][k % 4]), w=96, h=96)
        save_png(im, 'fx_' + n)
        meta['fx_' + n] = [im.width, im.height]
    Image.open(os.path.join(SRC, G % 'a3a40c83aedd9d02')).convert('RGB').resize((1280, 1280), Image.LANCZOS).save(os.path.join(OUT, 'grass.jpg'), quality=84)
    bg = Image.open(os.path.join(SRC, G % '01dff9c8305e70ed')).convert('RGB')
    bg.resize((720, 1280), Image.LANCZOS).save(os.path.join(OUT, 'bg.jpg'), quality=82)
    Image.open(os.path.join(SRC, G % '5db03a95d8508073')).convert('RGB').resize((1024, 1024), Image.LANCZOS).save(os.path.join(ROOT, 'release', 'icon.png'), optimize=True)
    cv = Image.open(os.path.join(SRC, G % 'd75923d01886677b')).convert('RGB')
    cv.resize((1080, 1440), Image.LANCZOS).save(os.path.join(ROOT, 'release', 'cover.png'), optimize=True)
    with open(os.path.join(OUT, 'sizes.json'), 'w') as f:
        json.dump(meta, f, indent=1, sort_keys=True)


if __name__ == '__main__':
    main()
