import os, re, shutil, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'douyin-xiaozhan')
MODULES = {'game-core.js': 'createCatDogGomoku', 'pets.js': 'PetArt'}

for name, export in MODULES.items():
    with open(os.path.join(ROOT, name), encoding='utf-8') as f:
        src = f.read()
    src, n = re.subn(r"if \(typeof module !== 'undefined' && module\.exports\) module\.exports = [^\n]*\n", '', src)
    src, m = re.subn(r"\}\)\(typeof window[^\n]*\);\s*$", '})(scope);\n', src)
    if n != 1 or m != 1:
        sys.exit('%s 的模块包装和预期的不一样' % name)
    with open(os.path.join(OUT, 'game', name), 'w', encoding='utf-8', newline='\n') as f:
        f.write('const scope = {};\n' + src + 'export const %s = scope.%s;\n' % (export, export))

art = os.path.join(OUT, 'art')
shutil.rmtree(art, ignore_errors=True)
os.makedirs(art)
with open(os.path.join(ROOT, 'game-core.js'), encoding='utf-8') as f:
    core = f.read()
used = set(re.findall(r"'([\w]+\.(?:png|jpg))'", core)) | {k + str(i) + '.png' for k in ('cat', 'dog') for i in range(1, 6)}
for name in sorted(used):
    path = os.path.join(ROOT, 'art', name)
    if os.path.exists(path):
        shutil.copyfile(path, os.path.join(art, name))

text = core
for folder, _, files in os.walk(OUT):
    if '.douyin' in folder or '.dy' in folder:
        continue
    for name in files:
        if name.endswith('.js') and 'sdk' not in name:
            with open(os.path.join(folder, name), encoding='utf-8') as f:
                text += f.read()
chars = ''.join(sorted({ch for lit in re.findall(r"'[^'\n]*'", text) for ch in lit if ord(ch) > 0x2000} | {chr(i) for i in range(32, 127)}))
font = os.environ.get('NOTO_SC', r'C:\Windows\Fonts\NotoSansSC-VF.ttf')
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
f = TTFont(font)
opt = subset.Options()
opt.name_IDs = [0, 1, 2, 13, 14]
opt.layout_features = []
s = subset.Subsetter(opt)
s.populate(text=chars)
s.subset(f)
f = instancer.instantiateVariableFont(f, {'wght': 700})
f.save(os.path.join(OUT, 'fonts', 'CatDog-Bold.ttf'))
missing = [ch for ch in chars if ord(ch) not in f.getBestCmap()]
print('art %d, font %d chars, missing %s' % (len(os.listdir(art)), len(chars), missing))
