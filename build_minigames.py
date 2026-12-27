"""同步微信 / 抖音小游戏工程：把共用的 pets.js / sfx.js / game-core.js 和 minigame/main.js 复制进两个工程的 js/ 目录。

用法：python build_minigames.py
之后直接用微信开发者工具导入 wechat-minigame/，用抖音开发者工具导入 douyin-minigame/。
"""
import os, shutil

ROOT = os.path.dirname(os.path.abspath(__file__))
SHARED = ['pets.js', 'sfx.js', 'game-core.js', os.path.join('minigame', 'main.js')]
TARGETS = ['wechat-minigame', 'douyin-minigame']

for t in TARGETS:
    dst = os.path.join(ROOT, t, 'js')
    os.makedirs(dst, exist_ok=True)
    for f in SHARED:
        shutil.copyfile(os.path.join(ROOT, f), os.path.join(dst, os.path.basename(f)))
    shutil.copytree(os.path.join(ROOT, 'art'), os.path.join(ROOT, t, 'art'), dirs_exist_ok=True, ignore=shutil.ignore_patterns('*.json'))
    own = os.path.join(ROOT, 'art-' + t.split('-')[0])
    if os.path.isdir(own):
        shutil.copytree(own, os.path.join(ROOT, t, 'art'), dirs_exist_ok=True)
    print(dst)
