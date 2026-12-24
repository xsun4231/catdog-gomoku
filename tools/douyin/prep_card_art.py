"""把仓库 art/ 里的游戏美术压成兴趣卡用的小图，再生成 9:16 的卡片背景。

用法：python tools/douyin/prep_card_art.py [草地背景.jpg]
- card-art/*.webp：卡片页用的棋子、头像、结算图和草地底图
- card-art/background.png：信息流里卡片背后的整张底图；只有给了草地背景（素材库 bg-meadow-day 的 bg0.jpg）才重做
落地页直接用 art/ 里的原图。做完之后跑 transfer-assets.cjs 传到平台。需要 Pillow。
"""
import os, sys
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ART = os.path.join(os.path.dirname(os.path.dirname(HERE)), 'art')
OUT = os.path.join(HERE, 'card-art')
os.makedirs(OUT, exist_ok=True)

# 名字 -> 最长边（约为卡片上显示大小的 3 倍）
SIZES = {'%s%d' % (k, i): 128 for k in ('cat', 'dog') for i in range(1, 6)}
SIZES.update(head_cat=128, head_dog=128, win_cat=300, win_dog=320, win_draw=320)
for name, size in SIZES.items():
    im = Image.open(os.path.join(ART, name + '.png')).convert('RGBA')
    f = size / max(im.size)
    im.resize((round(im.width * f), round(im.height * f)), Image.LANCZOS).save(
        os.path.join(OUT, name + '.webp'), 'WEBP', quality=76, alpha_quality=80, method=6)
Image.open(os.path.join(ART, 'grass.jpg')).convert('RGB').resize((640, 640), Image.LANCZOS).save(
    os.path.join(OUT, 'grass.webp'), 'WEBP', quality=60, method=6)

if len(sys.argv) > 1:
    # 上面是蓝天草地；最下面 30% 压成干净的深绿，宿主的标题和按钮要叠在那里
    W, H, DEEP = 1080, 1920, (58, 138, 84)
    im = Image.open(sys.argv[1]).convert('RGB').resize((W, H), Image.LANCZOS)
    mask = Image.new('L', (1, H))
    for y in range(H):
        f = min(1, max(0, (y / H - 0.52) / 0.19))
        mask.putpixel((0, y), round(255 * f * f * (3 - 2 * f)))
    Image.composite(Image.new('RGB', (W, H), DEEP), im, mask.resize((W, H))).save(os.path.join(OUT, 'background.png'), optimize=True)
    print('PrimaryColor #%02x%02x%02x' % DEEP)
