import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / 'douyin-xiaozhan'
HERE = Path(__file__).resolve().parent / 'preview'

out = Path(sys.argv[1]).resolve()
if out.exists() and any(out.iterdir()):
    sys.exit(f'{out} 不是空目录')
out.mkdir(parents=True, exist_ok=True)
for name in ['art', 'audio', 'fonts', 'game', 'scenes']:
    shutil.copytree(SRC / name, out / name, ignore=shutil.ignore_patterns('*.txt'))
for name in ['main.js', 'ui.js', 'cloud.js', 'sfx-player.js']:
    shutil.copy2(SRC / name, out / name)
page = (SRC / 'index.html').read_text('utf-8')
assert 'douyin-interact-bridge-sdk.js' in page
(out / 'game.html').write_text(page.replace('douyin-interact-bridge-sdk.js', 'fake-dy.js'), 'utf-8', newline='\n')
for name in ['index.html', 'fake-dy.js']:
    shutil.copy2(HERE / name, out / name)
print(sum(1 for p in out.rglob('*') if p.is_file()), '个文件')
