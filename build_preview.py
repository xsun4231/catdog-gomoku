"""生成小红书版的浏览器试玩页：把 xhs-minitool/ 原样复制到输出目录，只在 index.html 里多插一段本地缓存的替身。

用法：python build_xhs.py 1.0.3 && python build_preview.py [输出目录，默认 build/xhs-preview]
输出目录里的文件可以直接整包发布成网页（例如 claude.ai 的 Artifact）。
替身只提供小红书容器的 getStorage / setStorage（存在浏览器里），其余端能力按“旧客户端没有”处理。
"""
import os, shutil, sys

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(ROOT, 'xhs-minitool')
OUT = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.join(ROOT, 'build', 'xhs-preview')

HEAD = '''  <meta name="claude:search" content="猫狗五子棋小红书版的试玩页：黑猫对白狗的五子棋小游戏。玩家点草地棋盘落黑猫，和白狗 AI 轮流下，先连成五只就赢，连得越长棋子会变成越大的品种。A cute cats versus dogs gomoku (five in a row) mini game.">
  <script>
    /* 试玩页专用：小红书容器缓存的替身，正式包里没有这一段 */
    (function () {
      var mem = {};
      function read(k) { try { var v = localStorage.getItem(k); return v == null ? mem[k] : v; } catch (e) { return mem[k]; } }
      function write(k, v) { mem[k] = v; try { localStorage.setItem(k, v); } catch (e) { } }
      window.xhs = {
        launchOptions: { miniToolEnv: { buildVersion: 9460001 } },
        miniTool: {
          getStorage: function (o) { var v = read(o.key); return v == null ? Promise.reject(new Error('no data')) : Promise.resolve({ data: v }); },
          setStorage: function (o) { write(o.key, o.data); return Promise.resolve({}); },
        },
      };
    }());
  </script>
'''

if os.path.isdir(OUT):
    shutil.rmtree(OUT)
shutil.copytree(SRC, OUT)
page = os.path.join(OUT, 'index.html')
with open(page, encoding='utf-8') as f:
    html = f.read()
mark = '</title>\n'
if html.count(mark) != 1:
    sys.exit('index.html 里没有找到唯一的 </title>，请检查')
with open(page, 'w', encoding='utf-8', newline='\n') as f:
    f.write(html.replace(mark, mark + HEAD))
print(OUT)
