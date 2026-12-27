# 猫狗五子棋

「猫狗五子棋」的源码（当前版本 v1.0.7）：小红书小工具、抖音兴趣卡，以及微信小游戏、抖音小游戏两个移植版。黑猫对白狗的五子棋，棋子会随连子数“进化”。

## 目录

- `game-core.js` / `pets.js` / `sfx.js`：共用的游戏逻辑、宠物绘制和音效
- `art/`：游戏用的美术素材（Gemini 出图后抠图压缩），由 `python tools/prep_art.py` 从 `imgs/` 里的原图生成，棋子的头由 `tools/cut_heads.py` 从整只猫狗里裁出来；`imgs/` 不入库。图片没加载出来时，游戏退回代码画的版本
- `Gemini美术提示词.txt`：出这些图用的提示词
- `catdog-gomoku.html` / `breeds.html`：浏览器里直接打开的网页版和品种一览
- `xhs-minitool/`：小红书小工具的页面（`index.html`、`app.js`，其余三个 js 和 `art/` 由打包脚本从根目录复制）
- `minigame/main.js`：微信 / 抖音小游戏共用的平台适配（画布、触摸、存储、音频、振动、胶囊按钮避让）
- `art-wechat/`：只给微信版用的美术，同步时盖掉 `art/` 里的同名文件。微信上登记的名字是“萌宠猫狗五子棋”，备案要求截图里的名字和它一致，所以标题图单独一张，由 `python tools/wechat_title.py` 从 `art/title.png` 生成
- `wechat-minigame/`：微信小游戏工程，用微信开发者工具直接导入这个目录
- `douyin-minigame/`：抖音小游戏工程，用抖音开发者工具直接导入这个目录
- `douyin-card/`：抖音兴趣卡工程，`opencard/` 是信息流里的卡片（9×9 快棋），`src/` 是落地页（15×15，接着卡片上那一局）
- `douyin-xiaozhan/`：抖音小站工程，`scenes/feed.js` 是刷到时直接玩的 7×7 小棋盘，`scenes/detail.js` 是点进去的 15×15 大棋盘；`game/`、`art/`、`fonts/` 由脚本生成
- `tools/douyin/`：兴趣卡的素材、同步、传图和网页试玩脚本
- `tests/`：小游戏适配层的冒烟测试和浏览器预览页
- `promo/`：宣传图渲染页
- `release/`：图标、封面和上架资料（zip 包不入库）
- `build_xhs.py`：小红书打包脚本
- `build_preview.py`：把 `xhs-minitool/` 变成可以在网页里试玩的一份（存储换成浏览器的，游戏代码不变）
- `build_minigames.py`：把共用的 js 同步进两个小游戏工程

## 打包

```
python build_xhs.py 1.0.7
```

会生成 `release/catdog-gomoku-1.0.7.zip`。改了游戏或美术后，用 `python build_preview.py <输出目录>` 生成网页试玩版。

## 玩法细节

- 棋盘下面写着轮到谁、差一只就赢、该堵哪边；每局可以悔 3 步，悔棋会把白狗的上一手一起收回。
- 下过棋再点右上角重开会先确认；双方一共不到 6 手就重开的不算输。
- 难度 0～10 级，不在界面上显示：赢 2 局升 1 级，输 1 局降 1 级。
- 连胜榜：悔棋键右边的按钮写着现在几连胜，点开是「我的连胜榜」，记自己最长的 5 次连胜（2 局起算）。输一局或中途重开算输时连胜归零并记入榜单，平局不影响。只存在本机（`streak`、`streak-top` 两个键），不联网、不和别人比；小红书版要把新键加进 `xhs-minitool/app.js` 的 `STORE_KEYS` 才会存下来。兴趣卡卡面上的 9×9 快棋不计连胜。
- 双指缩放后保持视角，白狗落在画面外或一局结束时恢复。
- 没下完的棋会存下来，再进来接着下；切到后台时暂停。小游戏版由 `minigame/main.js` 存 `moves`、`undo-left` 两个键，用 `onHide` / `onShow` 暂停和继续。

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

## 抖音兴趣卡

落地页用的是根目录的同一份 `game-core.js`，卡片是单独写的小棋盘，规则在 `douyin-card/opencard/src/lib/gomoku.ts`。设计说明见 `douyin-card/DESIGN.md`。改了共用代码或 `art/` 后按顺序跑：

```
python tools/douyin/prep_card_art.py       # 压出卡片用的小图（tools/douyin/card-art/）
python tools/douyin/sync_game.py           # 同步游戏代码
node tools/douyin/render_sfx.cjs           # 只有改了 sfx.js 才需要：重新录音效
node tools/douyin/transfer-assets.cjs      # 把新图和改过的图传到平台，写好地址表和背景图地址
```

检查和网页试玩（先在 `douyin-card/` 和 `douyin-card/opencard/` 各跑一次 `pnpm install`）：

```
cd douyin-card && pnpm lint
node tools/douyin/build-preview.mjs        # 在仓库根目录跑，生成 douyin-card/dist-web/，用的是仓库里的原图
```

推到抖音沙箱要在登录了 `interest-card-cli` 的电脑上，在 `douyin-card/` 里 `interest-card-cli push`、`verify`，再用 `browser` 截图。

平台项目 `card_7722700048580168463_ext`（2026-12-24 建，个人页作品），已推到沙箱，verify 通过，卡片和落地页都在沙箱里试玩过。没送审，没发布；项目图标、简介、搜索词和作品封面还没配，发布前要补。

- 换一台电脑接着改：先 `interest-card-cli pull <项目 ID>` 到别的空目录，再把里面的 `.dycard`、`.agents` 复制进 `douyin-card/`。
- 看落地页接棋要带棋谱参数打开，例如 `interest-card-cli browser open --page "pages/index/index?m=4041504252605149"`；预览壳里点卡片按钮不会切页。
- Windows 上 `pnpm lint` 会报 `spawn EINVAL`，改成在 `douyin-card/`、`opencard/`、`server/` 里分别跑 `npx tsc --noEmit` 和 `npx eslint`。
- 本地 `pnpm install` 会改写锁文件，装完用 `git restore` 还原，不要推上去。

- 抖音右侧的头像、点赞、分享会盖住卡片右边约 32px，棋盘和按钮已经让开，新加的按钮也不要放在那里。
- 落地页样式里的 `margin`、`padding`、`border`、`line-height` 要带 `!important` 或者写成行内样式，不然会被抖音端构建清成 0。
- 本地构建落地页时如果报找不到 `@babel/plugin-proposal-decorators`，用 `pnpm install --config.public-hoist-pattern='@babel/*'` 重装一次。

## 抖音小站

```
python tools/xiaozhan/build.py                          # 改了游戏、美术或文字后重新生成 game/、art/、fonts/
node tools/douyin/render_sfx.cjs --xiaozhan             # 只有改了 sfx.js 才需要：重新录 44.1 kHz 的 MP3
python tools/xiaozhan/build_preview.py <空目录>         # 网页试玩版，抖音的接口换成假的
douyin-interact-bridge-cli check douyin-xiaozhan
douyin-interact-bridge-cli pack douyin-xiaozhan --out <文件.zip>
```

- 平台只收打包好的 MP3，不许运行时合成声音；不许弹窗和自己的静音键，所以重开确认、胜负都画在按钮和棋盘的位置上，连胜只留一行字。
- 小棋盘只用大棋盘正中的 7×7，棋谱可以原样带进大棋盘接着下。小棋盘每次都从空棋盘开始，不计连胜和难度，白狗最高 4 级；大棋盘没下完的棋存在抖音云存档里。
- `game-core.js` 的 `P.view` 是给它换排版用的，不传时其他版本的画面不变。抖音原生画布没有 `clip`，传了 `P.view` 就用离屏画布遮罩。
- 电脑端没有刷到时的小棋盘，只有横屏的 15×15 大棋盘，和手机版共用素材和逻辑，排版在 `tools/xiaozhan/pc/`。打包：`python tools/xiaozhan/build_pc.py <空目录>`，再 `douyin-interact-bridge-cli pack-pc <那个目录> --out <文件.zip>`；`upload-pc` 同时给 `--mobile-package` 和 `--pc-package`，两端才会在同一个作品里。
- 封面是 `release/xiaozhan-cover.png`（竖版）和 `release/xiaozhan-cover-pc.png`（横版）。
- 每个作品只能投稿一次，投稿后不能更新。
