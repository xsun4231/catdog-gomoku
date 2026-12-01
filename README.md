# 猫狗五子棋

小红书小工具「猫狗五子棋」的源码（当前版本 v1.0.2）。黑猫对白狗的五子棋，棋子会随连子数“进化”。

## 目录

- `game-core.js` / `pets.js` / `sfx.js`：共用的游戏逻辑、宠物绘制和音效
- `catdog-gomoku.html` / `breeds.html`：浏览器里直接打开的网页版和品种一览
- `xhs-minitool/`：小红书小工具的页面（`index.html`、`app.js`，其余三个 js 由打包脚本从根目录复制）
- `promo/`：宣传图渲染页
- `release/`：图标、封面和上架资料（zip 包不入库）
- `build_xhs.py`：打包脚本

## 打包

```
python build_xhs.py 1.0.2
```

会生成 `release/catdog-gomoku-1.0.2.zip`。
