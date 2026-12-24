# 猫狗五子棋 · DESIGN

Surface: both（兴趣卡 + 兴趣卡落地页，个人页作品形态）

## 视觉方向

- 主视觉：草地棋盘上的一颗颗猫头和狗头。黑猫是玩家，白狗是对手。棋子只有头，居中放在格子里，脸宽不超过格子的 84%，棋盘线始终看得见。
- 连成几只，这一串就换成对应的品种：一只是折耳猫或吉娃娃，五只是缅因猫或萨摩耶。不用看文字也知道哪一串快赢了。
- 构图：小卡左右构图，中卡和大卡上下构图，棋盘在每一档都是最大的一块。
- 避让：在抖音里头像、点赞、评论、分享竖排盖住卡片右边约 32px，从比分栏下面开始。棋盘和按钮整体靠左，右边留出 34px；比分栏在它上面，可以用满宽度。
- 底板：奶油色，棕色文字，粉色主按钮，和落地页的纸面、按钮同一套颜色。
- 背景利用：9:16 背景是蓝天草地，下方压成深绿，宿主的标题和按钮叠在深绿上。
- 高光动效：
  1. 落子：从上方落下，压扁再弹回，460ms。
  2. 换品种：连子增加时，整串棋子一起弹一下。
  3. 获胜：连成五只的棋子依次跳起，格子发亮，1.4 秒后弹出结算图。
- 记忆点：五只一样的猫排成一排一起跳，然后缅因猫坐着舔爪子。

## 任务与核心交互

- 兴趣卡：9×9 的快棋。从空棋盘开始，玩家执黑猫先下，点空格落子（用户 2026-12-24 定的，不再自动摆子，重开也一样）。对手的水平随输赢升降。只用点击，不做拖动。
- 兴趣卡落地页：15×15 的完整版。棋盘可以双指缩放和拖动，对手水平也随输赢升降，进度存在本机。
- 衔接：「去大棋盘接着下」把卡片上的棋谱带过去，九路棋盘落在十五路棋盘的正中，轮到谁就由谁接着下。玩家在大棋盘多下了几步又退回来，再点进去会回到走得更远的那一局。

## 唯一可见视觉重点

草地棋盘。卡片和落地页用同一套棋子和草地。

## 设计取舍

- 玩法核心关系：看棋盘（问题）→ 点空格（操作）→ 换品种、连成五只（反馈）→ 结算图（结果）。
- 阅读顺序：棋盘 → 提示文字 → 按钮。
- 卡片用九路小棋盘：十五路棋盘放在小卡上每格只有约 18px，点不准。
- 不做金币、奖励、排行榜和任何外部链接。

## OpenCard 主题

面板材质：奶油色近乎不透明，1px 浅棕细边，12px 圆角。

```css
--text-primary: rgba(107, 74, 58, 1);
--text-secondary: rgba(107, 74, 58, 0.78);
--text-tertiary: rgba(107, 74, 58, 0.6);
--text-quaternary: rgba(107, 74, 58, 0.36);
--text-disabled: rgba(107, 74, 58, 0.3);
--text-inverse: rgba(255, 255, 255, 1);
--line-primary: rgba(240, 207, 168, 1);
--line-default: rgba(240, 207, 168, 0.7);
--line-subtle: rgba(240, 207, 168, 0.4);
--bg-primary: rgba(255, 255, 255, 1);
--bg-default: rgba(255, 244, 230, 1);
--bg-subtle: rgba(255, 244, 230, 0.6);
--status-warning: rgba(201, 126, 20, 1);
--status-success: rgba(58, 138, 84, 1);
--status-info: rgba(62, 124, 178, 1);
--status-error: rgba(204, 58, 92, 1);
--widget-bg: rgba(255, 250, 242, 0.96);
--widget-border: rgba(240, 207, 168, 0.9);
--cta-bg: rgba(212, 74, 108, 1);
--cta-fg: rgba(255, 255, 255, 1);
--widget-shadow: none;
--item-bg: rgba(255, 255, 255, 1);
--item-border: rgba(240, 207, 168, 1);
--item-text: rgba(107, 74, 58, 1);
--item-selected-bg: rgba(255, 226, 232, 1);
--item-selected-border: rgba(212, 74, 108, 1);
--item-selected-text: rgba(170, 44, 78, 1);
--result-bg: transparent;
--result-border: rgba(240, 207, 168, 1);
--status-success-bg: rgba(58, 138, 84, 0.14);
--status-success-border: transparent;
--status-error-bg: rgba(204, 58, 92, 0.12);
--status-error-border: transparent;
```

## 素材计划

| ID | 用途/消费页面 | 来源/生产方式 | 显示尺寸/相对比例 | 透明 | 状态 | 资源映射位置 |
| --- | --- | --- | --- | --- | --- | --- |
| cats / dogs | 棋子（卡片） | 用户的 Gemini 原图裁出头部（仓库的 tools/cut_heads.py） | 格子的 84% 宽 | 透明 | ready | opencard/src/data/art.ts |
| grass | 棋盘草地（卡片） | 用户的 Gemini 原图 | 1:1 | 不透明 | ready | opencard/src/data/art.ts |
| results | 结算图（卡片） | 用户的 Gemini 原图 | 约棋盘宽的一半 | 透明 | ready | opencard/src/data/art.ts |
| fullArt | 落地页整套美术 | 用户的 Gemini 原图 | 按画布缩放 | 透明 | ready | src/game/art.ts |
| bg | 兴趣卡 9:16 背景 | 素材库 bg-meadow-day，下方压成深绿 | 9:16 | 不透明 | ready | feed/feed-card.json |
| bgm | 背景音乐 | 平台曲库 | 无 | 无 | ready | feed/feed-card.json |

图片都转存在平台上（tools/douyin/transfer-assets.cjs），地址表是 opencard/src/data/art-urls.ts 和 src/game/art.ts。卡片首屏画完后提前取回其他品种的图，免得换品种时闪白。落地页等图到齐再开局，最多等 5 秒。

## OpenCard

变体与状态：
- 轮到玩家：空棋盘提示「你先下，连成五只就赢」，之后「轮到你了」；玩家差一只时「再来一只就赢！」，白狗差一只时「小心，快堵住白狗」。小卡用两三个字的短句。
- 对手思考：狗的头像亮起，提示「白狗在想…」，棋盘暂时不响应点击。
- 结束：连成五只的格子发亮，随后弹出结算图和「再来一局」。

| 区域 | 动作 | 可见反馈 |
| --- | --- | --- |
| 空格 | 点击 | 猫头落下，狗随后应一手 |
| 已有棋子的格子 | 点击 | 不动 |
| 重开 / 再来一局 | 点击 | 清空棋盘，玩家先下，比分保留 |
| 去大棋盘接着下（小卡是「大棋盘」） | 点击 | 进入落地页，接着同一局 |
| 去大棋盘玩（棋盘还空着，或一局下完后） | 点击 | 进入落地页，接着上次没下完的大棋盘，没有就开新的一局 |

## 落地页

整页一块画布：奶油色纸面、标题字、带土边的草地棋盘、下方双方头像。标题左边是静音，右边是重开。切到后台时整局暂停，回来接着下。

## 视觉交接契约

```json
{
  "surface": "both",
  "mode": "image",
  "nativeReason": null,
  "basis": "猫狗五子棋的棋子就是猫和狗的头，连子越多换成越稀有的品种，棋子、草地和结算图都必须用图片表达。",
  "visualFocus": "草地棋盘上的猫头和狗头：兴趣卡上是占满主要面积的 9×9 小棋盘，落地页是同一套棋子和草地的 15×15 大棋盘，从卡片过去时接着同一局。",
  "assets": [
    {
      "id": "cats",
      "role": "subject",
      "status": "ready",
      "resourceFile": "opencard/src/data/art-urls.ts",
      "observation": "五只只有头的猫：闭眼的黑折耳、灰虎斑、蓝眼暹罗、蓝眼黑白布偶、眯眼笑的缅因，深紫色描边，透明底，下巴处没有项圈和身体残留，缩到 25px 仍能分辨。"
    },
    {
      "id": "dogs",
      "role": "subject",
      "status": "ready",
      "resourceFile": "opencard/src/data/art-urls.ts",
      "observation": "五只只有头的狗：闭眼的吉娃娃、柯基、柴犬、垂耳的骑士查理王、眯眼笑的萨摩耶，棕色描边，透明底，毛色浅，和深色的猫一眼就能分开。"
    },
    {
      "id": "grass",
      "role": "scene",
      "status": "ready",
      "resourceFile": "opencard/src/data/art-urls.ts",
      "observation": "俯视的浅绿草地，四周有小花和三叶草，中间干净，棋盘线和棋子压在上面都清楚。"
    },
    {
      "id": "results",
      "role": "subject",
      "status": "ready",
      "resourceFile": "opencard/src/data/art-urls.ts",
      "observation": "三张结算图：舔爪子的缅因猫、四脚朝天睡觉的萨摩耶、平局时在一起的猫和狗，全身、透明底。"
    },
    {
      "id": "fullArt",
      "role": "subject",
      "status": "ready",
      "resourceFile": "src/game/art.ts",
      "observation": "落地页用的同一套美术的大图，另有标题字、带土边的草地棋盘框、爱心、星星和彩纸，透明底。"
    }
  ],
  "states": [
    {
      "surface": "OpenCard",
      "state": "initial",
      "focalContent": "空的 9×9 草地棋盘，提示玩家先下。",
      "assetIds": [
        "cats",
        "dogs",
        "grass"
      ],
      "small": "左右构图：左边窄列放双方头像、比分、短提示、重开和大棋盘按钮，右边是正方形棋盘，约 246px，最右边 24px 让给抖音的头像和点赞；棋子按格子比例缩放，不变形。",
      "larger": "上下构图：顶部一行是双方头像、比分和提示，中间棋盘靠左铺满，抖音实际的 343×436 下约 297px、中档约 314px、大档约 352px，底部是重开和去大棋盘接着下。"
    },
    {
      "surface": "OpenCard",
      "state": "result",
      "focalContent": "棋盘压暗，中间弹出结算图、谁赢了和再来一局。",
      "assetIds": [
        "results",
        "grass"
      ],
      "small": "结算面板盖在棋盘上，图按棋盘大小等比缩放；左列保留比分、重开和大棋盘入口。",
      "larger": "结算面板居中盖在更大的棋盘上，顶部比分和底部两个按钮保持可见可点。"
    },
    {
      "surface": "MicroApp",
      "state": "result",
      "focalContent": "15×15 大棋盘下完一局后弹出结算图和再来一局，彩纸和爱心落下。",
      "assetIds": [
        "fullArt"
      ],
      "small": "棋盘按画布宽度铺满，标题和头像贴着棋盘上下排列，结算面板居中。",
      "larger": "棋盘保持满宽，标题、棋盘和头像作为一组落在画布中部，结算面板随棋盘宽度放大。"
    },
    {
      "surface": "MicroApp",
      "state": "initial",
      "focalContent": "从卡片过来时，卡片上的棋子一只一只落到大棋盘中间，然后接着下。",
      "assetIds": [
        "fullArt"
      ],
      "small": "同一套布局，棋盘满宽。",
      "larger": "同一套布局，棋盘满宽。"
    }
  ]
}
```
