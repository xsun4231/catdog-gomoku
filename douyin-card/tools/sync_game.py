"""把仓库根目录的共用游戏代码做成落地页能 import 的模块，并列出落地页的图片。

用法：python douyin-card/tools/sync_game.py（改了 game-core.js / pets.js / sfx.js 或 src/assets 之后跑一次）
生成 src/game/{game-core,pets,sfx}.js 和 src/game/art.ts，都不要手改。
"""
import os, re

CARD = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ROOT = os.path.dirname(CARD)
OUT = os.path.join(CARD, 'src', 'game')
ASSETS = os.path.join(CARD, 'src', 'assets')
NOTE = '// 由 douyin-card/tools/sync_game.py 从仓库根目录的 %s 生成，不要手改\n'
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

files = sorted(f for f in os.listdir(ASSETS) if f.endswith(('.png', '.jpg')))
ident = lambda f: re.sub(r'\W', '_', f)
with open(os.path.join(OUT, 'art.ts'), 'w', encoding='utf-8', newline='\n') as f:
    f.write('// 由 douyin-card/tools/sync_game.py 生成，不要手改\n')
    f.writelines("import %s from '@/assets/%s'\n" % (ident(x), x) for x in files)
    f.write('\n/** 游戏代码里的图片名 -> 打包后的地址 */\nexport const ART: Record<string, string> = {\n')
    f.writelines("  '%s': %s,\n" % (x, ident(x)) for x in files)
    f.write('}\n')
print('src/game: %d modules, %d images' % (len(MODULES), len(files)))
