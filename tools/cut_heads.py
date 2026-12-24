"""从趴姿的猫狗原图里只取出头，做成棋子。

原图里头和身体之间大多有一圈深色描边。HEADS 里记了这条描边上的几个点（按图高 700 的坐标，从左边头身相接处沿下巴到右边），
脚本在相邻两点之间沿着最深的线走，把线以下的身体去掉。缅因猫和萨摩耶的下巴是蓬松的毛，没有完整描边，直接照着点画。
由 prep_art.py 调用。
"""
import heapq
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

SCALE = 700  # HEADS 坐标对应的图高
HEADS = {
    'cat1': {'path': [(156, 456), (200, 478), (330, 498), (450, 485), (540, 455), (600, 400), (640, 330), (639, 246)], 'whiskers': True, 'width': 15},
    'cat2': {'path': [(140, 470), (200, 492), (310, 505), (430, 490), (520, 455), (580, 400), (600, 330), (595, 270)], 'whiskers': True, 'width': 15},
    'cat3': {'path': [(165, 470), (220, 495), (300, 508), (430, 490), (520, 455), (580, 390), (600, 330), (588, 284)], 'whiskers': True, 'width': 14},
    'cat4': {'path': [(165, 463), (200, 472), (290, 492), (365, 500), (450, 494), (530, 472), (578, 465), (582, 448), (635, 434), (625, 408),
                      (660, 395), (683, 372), (655, 325), (682, 305), (644, 272)], 'whiskers': True, 'width': 13, 'smooth': 3},
    'cat5': {'path': [(97, 421), (113, 412), (140, 410), (146, 432), (162, 448), (204, 440), (212, 462), (240, 452), (262, 470), (300, 474), (326, 460),
                      (352, 461), (392, 450), (432, 467), (452, 434), (492, 441), (502, 408), (526, 420), (520, 386), (552, 356), (536, 340), (524, 294)],
             'fluffy': True, 'width': 6},
    'dog1': {'path': [(155, 470), (220, 498), (300, 508), (400, 498), (490, 455), (530, 400), (529, 318)], 'width': 12},
    'dog2': {'path': [(98, 455), (170, 485), (240, 495), (330, 485), (420, 455), (450, 420), (475, 395), (485, 350), (470, 325)], 'width': 11, 'smooth': 3},
    'dog3': {'path': [(90, 430), (160, 458), (240, 472), (330, 460), (420, 420), (470, 370), (488, 316)], 'width': 11},
    'dog4': {'path': [(226, 397), (300, 421), (365, 432), (440, 425), (533, 388), (545, 430), (605, 465), (675, 425), (710, 380), (703, 350), (715, 286)], 'width': 11, 'outside': (212, 430)},
    'dog5': {'path': [(97, 405), (118, 424), (150, 438), (184, 444), (208, 451), (232, 465), (262, 474), (300, 467), (332, 470), (376, 464), (420, 458),
                      (458, 451), (490, 431), (508, 409), (538, 413), (548, 386), (544, 355), (563, 350), (568, 325), (558, 292)],
             'fluffy': True, 'width': 9},
}


def darkest_line(lum, a, b, pad=30):
    """a 到 b 之间最深的一条线（在两点附近的小窗口里找最短路）"""
    h, w = lum.shape
    x0, x1 = max(0, min(a[0], b[0]) - pad), min(w, max(a[0], b[0]) + pad)
    y0, y1 = max(0, min(a[1], b[1]) - pad), min(h, max(a[1], b[1]) + pad)
    cost = 1 + (lum[y0:y1, x0:x1] / 32.0) ** 2
    start, goal = (a[1] - y0, a[0] - x0), (b[1] - y0, b[0] - x0)
    dist, back, heap = {start: 0}, {}, [(0, start)]
    while heap:
        d, p = heapq.heappop(heap)
        if p == goal:
            break
        if d > dist[p]:
            continue
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                q = (p[0] + dy, p[1] + dx)
                if (dy or dx) and 0 <= q[0] < cost.shape[0] and 0 <= q[1] < cost.shape[1]:
                    nd = d + cost[q] * (1.414 if dy and dx else 1)
                    if nd < dist.get(q, 1e18):
                        dist[q], back[q] = nd, p
                        heapq.heappush(heap, (nd, q))
    line = [goal]
    while line[-1] != start:
        line.append(back[line[-1]])
    return [(x + x0, y + y0) for y, x in reversed(line)]


def smooth(line, r=6):
    """描边找出来是一格一格的，前后取平均磨顺；两端不动"""
    pts = np.array(line, np.float32)
    out = [pts[max(0, i - min(r, i, len(pts) - 1 - i)):i + min(r, i, len(pts) - 1 - i) + 1].mean(0) for i in range(len(pts))]
    return [tuple(map(float, p)) for p in out]


def fill_from(allowed, seed):
    m = Image.fromarray((allowed * 255).astype(np.uint8)).copy()  # 不 copy 的话 floodfill 改不动它
    ImageDraw.floodfill(m, seed, 128)
    return np.asarray(m) == 128


def grow(mask, r):
    return np.asarray(Image.fromarray((mask * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(2 * r + 1))) > 128


def shrink(mask, r):
    return ~grow(~mask, r)


def cut(name, im):
    """im 是抠好底、裁到边的整只（RGBA）。返回只剩头的图，和不算胡须的左右边界"""
    spec = HEADS[name]
    W, H = round(im.width * SCALE / im.height), SCALE
    small = np.asarray(im.resize((W, H), Image.LANCZOS)).astype(np.float32)
    solid = small[..., 3] > 40
    line = [tuple(map(float, p)) for p in spec['path']]
    if not spec.get('fluffy'):
        # 先模糊一点再找，线会走在描边正中间
        soft = np.asarray(im.resize((W, H), Image.LANCZOS).filter(ImageFilter.GaussianBlur(4))).astype(np.float32)
        lum = soft[..., :3].mean(2) * (soft[..., 3] / 255) + 255 * (1 - soft[..., 3] / 255)
        found = []
        for a, b in zip(spec['path'], spec['path'][1:]):
            found += darkest_line(lum, a, b)[1 if found else 0:]
        line = smooth(found, spec.get('smooth', 6))
    # 两头接到画外的空白处，才能把头和身体完全隔开
    (x0, y0), (x1, y1) = line[0], line[-1]
    wall = Image.new('L', (W, H), 0)
    ImageDraw.Draw(wall).line([spec.get('outside', (x0 - 26, y0 + 6))] + line + [(x1 + 30, y1 - 40)], fill=255, width=3)
    middle = (int(np.mean([p[0] for p in line])), int(min(p[1] for p in line)))
    head = fill_from(solid & (np.asarray(wall) < 128), middle)
    # 去掉胡须一样细的尖，剩下的是头本身
    core = grow(shrink(head, 5), 5) & head
    xs = np.where(core.any(0))[0]
    left, right = int(xs[0]), int(xs[-1])
    # 下巴这一段重新描一遍，颜色取自头顶的描边：原图这里压着项圈和身体，直接裁会带上杂色
    ring = shrink(core, 3) & ~shrink(core, 6)
    ring[int(min(p[1] for p in line)):] = False
    color = np.median(small[ring][:, :3], axis=0)

    f = im.height / SCALE
    size = im.size
    def big(mask):
        return Image.fromarray((mask * 255).astype(np.uint8)).resize(size, Image.LANCZOS)
    pen = Image.new('L', size, 0)
    d = ImageDraw.Draw(pen)
    r = spec['width'] * f / 2
    pts = [(x * f, y * f) for x, y in line]
    d.line(pts, fill=255, width=round(2 * r), joint='curve')
    for x, y in (pts[0], pts[-1]):
        d.ellipse([x - r, y - r, x + r, y + r], fill=255)
    pen = np.asarray(pen.filter(ImageFilter.GaussianBlur(1))).astype(np.float32) / 255
    a = np.asarray(im).astype(np.float32).copy()
    a[..., :3] = a[..., :3] * (1 - pen[..., None]) + color * pen[..., None]
    inside = np.asarray(big(core).filter(ImageFilter.GaussianBlur(1.2))).astype(np.float32)
    a[..., 3] = np.maximum(np.minimum(a[..., 3], inside), pen * 255)
    out = Image.fromarray(a.clip(0, 255).astype(np.uint8), 'RGBA')
    if spec.get('whiskers'):
        # 右边的胡须压在身上，拿左边露在外面的胡须镜像过去
        rows = np.arange(H)[:, None]
        tips = head & ~core & (np.arange(W) < left + 60) & (rows > 250) & (rows < 440)
        w = np.asarray(im).copy()
        w[..., 3] = np.minimum(w[..., 3], np.asarray(big(grow(tips, 1))))
        whisker = Image.fromarray(w, 'RGBA')
        mirrored = Image.new('RGBA', size, (0, 0, 0, 0))
        mirrored.paste(whisker.transpose(Image.Transpose.FLIP_LEFT_RIGHT), (round((left + right) * f - im.width), 0))
        out = Image.alpha_composite(Image.alpha_composite(whisker, mirrored), out)
    return out, (left * f, right * f)
