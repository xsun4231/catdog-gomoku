# 猫狗五子棋

「猫狗五子棋」的源码（当前版本 v1.0.4）：小红书小工具，以及微信小游戏、抖音小游戏两个移植版。黑猫对白狗的五子棋，棋子会随连子数“进化”。

## 目录

- `game-core.js` / `pets.js` / `sfx.js`：共用的游戏逻辑、宠物绘制和音效
- `art/`：游戏用的美术素材（Gemini 出图后抠图压缩），由 `python tools/prep_art.py` 从 `imgs/` 里的原图生成；`imgs/` 不入库。图片没加载出来时，游戏退回代码画的版本
- `Gemini美术提示词.txt`：出这些图用的提示词
- `catdog-gomoku.html` / `breeds.html`：浏览器里直接打开的网页版和品种一览
- `xhs-minitool/`：小红书小工具的页面（`index.html`、`app.js`，其余三个 js 和 `art/` 由打包脚本从根目录复制）
- `minigame/main.js`：微信 / 抖音小游戏共用的平台适配（画布、触摸、存储、音频、振动、胶囊按钮避让）
- `wechat-minigame/`：微信小游戏工程，用微信开发者工具直接导入这个目录
- `douyin-minigame/`：抖音小游戏工程，用抖音开发者工具直接导入这个目录
- `tests/`：小游戏适配层的冒烟测试和浏览器预览页
- `promo/`：宣传图渲染页
- `release/`：图标、封面和上架资料（zip 包不入库）
- `build_xhs.py`：小红书打包脚本
- `build_preview.py`：把 `xhs-minitool/` 变成可以在网页里试玩的一份（存储换成浏览器的，游戏代码不变）
- `build_minigames.py`：把共用的 js 同步进两个小游戏工程

## 打包

```
python build_xhs.py 1.0.4
```

会生成 `release/catdog-gomoku-1.0.4.zip`。改了游戏或美术后，用 `python build_preview.py <输出目录>` 生成网页试玩版。

## 微信 / 抖音小游戏

三个平台共用根目录的 `game-core.js` / `pets.js` / `sfx.js`，两个小游戏工程再共用 `minigame/main.js`，各自只有一个两行的 `game.js`。改了共用代码或 `art/` 后同步一次（会把 `art/` 也复制进两个工程）：

```
python build_minigames.py
```

- 微信：微信开发者工具 → 导入项目 → 选 `wechat-minigame/`，`project.config.json` 里已经填了本人账号下的小游戏 AppID。
- 抖音：抖音开发者工具 → 导入项目 → 选 `douyin-minigame/`，AppID 填自己的小游戏 AppID（`project.config.json` 里的 `testAppId` 是占位）。

不用开发者工具也能先检查：

```
node tests/minigame-smoke.js wechat
node tests/minigame-smoke.js douyin
python -m http.server 8765   # 然后打开 http://localhost:8765/tests/minigame-shim.html?p=wechat 或 ?p=douyin
```

这两项只验证适配层的调用路径和画面，声音、振动、胶囊按钮位置要在开发者工具和真机上确认。
