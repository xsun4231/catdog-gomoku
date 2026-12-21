"""打包小红书小工具：把共用的 pets.js / sfx.js / game-core.js 复制进 xhs-minitool/，再压成 release/ 里的 zip。

用法：python build_xhs.py 1.0.0
zip 里 index.html 直接在根目录；只收规范允许的文件类型。
"""
import os, shutil, sys, zipfile

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(ROOT, 'xhs-minitool')
OUT = os.path.join(ROOT, 'release')
SHARED = ['pets.js', 'sfx.js', 'game-core.js']
ALLOWED = {'.html', '.css', '.js', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.woff', '.woff2', '.json'}

version = sys.argv[1] if len(sys.argv) > 1 else '1.0.0'
for f in SHARED:
    shutil.copyfile(os.path.join(ROOT, f), os.path.join(SRC, f))
shutil.copytree(os.path.join(ROOT, 'art'), os.path.join(SRC, 'art'), dirs_exist_ok=True, ignore=shutil.ignore_patterns('*.json'))

os.makedirs(OUT, exist_ok=True)
zpath = os.path.join(OUT, 'catdog-gomoku-%s.zip' % version)
if os.path.exists(zpath):
    os.remove(zpath)
with zipfile.ZipFile(zpath, 'w', zipfile.ZIP_DEFLATED) as z:
    for dirpath, dirs, files in os.walk(SRC):
        dirs[:] = [d for d in dirs if not d.startswith('.') and d != 'node_modules']
        for name in sorted(files):
            if name.startswith('.') or os.path.splitext(name)[1].lower() not in ALLOWED or name.endswith('.map'):
                continue
            full = os.path.join(dirpath, name)
            z.write(full, os.path.relpath(full, SRC).replace(os.sep, '/'))
print(zpath)
