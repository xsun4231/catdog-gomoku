import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / 'douyin-xiaozhan'
HERE = Path(__file__).resolve().parent / 'pc'

out = Path(sys.argv[1]).resolve()
if out.exists() and any(out.iterdir()):
    sys.exit(f'{out} 不是空目录')
out.mkdir(parents=True, exist_ok=True)
for name in ['art', 'audio', 'fonts', 'game']:
    shutil.copytree(SRC / name, out / name, ignore=shutil.ignore_patterns('*.txt'))
for path in [SRC / 'ui.js', SRC / 'cloud.js', SRC / 'sfx-player.js', *HERE.iterdir()]:
    shutil.copy2(path, out / path.name)
print(sum(1 for p in out.rglob('*') if p.is_file()), '个文件')
