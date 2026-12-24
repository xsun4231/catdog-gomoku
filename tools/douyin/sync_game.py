"""把仓库根目录的共用游戏代码做成落地页能 import 的模块。

用法：python tools/douyin/sync_game.py（改了 game-core.js / pets.js / sfx.js 之后跑一次）
生成 douyin-card/src/game/{game-core,pets,sfx}.js，不要手改。
"""
import os, re

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CARD = os.path.join(ROOT, 'douyin-card')
OUT = os.path.join(CARD, 'src', 'game')
NOTE = '// 由 tools/douyin/sync_game.py 从仓库根目录的 %s 生成，不要手改\n'
MODULES = {'game-core.js': 'createCatDogGomoku', 'pets.js': 'PetArt', 'sfx.js': 'Sfx'}

os.makedirs(OUT, exist_ok=True)
for name, export in MODULES.items():
    with open(os.path.join(ROOT, name), encoding='utf-8') as f:
        src = f.read()
    # 去掉挂到 module.exports / window 上的那层包装，改成标准的 export
    src, n = re.subn(r"if \(typeof module !== 'undefined' && module\.exports\) module\.exports = [^\n]*\n", '', src)
    src, m = re.subn(r"\}\)\(typeof window[^\n]*\);\s*$", '})(scope);\n', src)
    if n != 1 or m != 1:
        raise SystemExit('%s 的模块包装和预期的不一样，先看一下再改这里' % name)
    with open(os.path.join(OUT, name), 'w', encoding='utf-8', newline='\n') as f:
        f.write(('' if name == 'pets.js' else '/* eslint-disable */\n') + NOTE % name + 'const scope = {};\n' + src + 'export const %s = scope.%s;\n' % (export, export))

print('src/game: %d modules' % len(MODULES))
