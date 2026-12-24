// 卡片和落地页各用到哪些图。transfer-assets.cjs 按它传到平台，build-preview.mjs 按它打包网页试玩版。
const fs = require('fs')
const path = require('path')

const CARD_DIR = path.join(__dirname, 'card-art')
const LANDING_DIR = path.resolve(__dirname, '../../art')
/** 游戏里已经不用、或者只有小游戏才用的图 */
const UNUSED = ['icon_back.png', 'fx_conf5.png', 'fx_ring2.png', 'fx_trail.png']

const list = (dir, ext) => fs.readdirSync(dir).filter((f) => ext.test(f)).sort()

module.exports = {
  CARD_DIR,
  LANDING_DIR,
  BACKGROUND: 'background.png',
  CARD_FILES: list(CARD_DIR, /\.webp$/),
  LANDING_FILES: list(LANDING_DIR, /\.(png|jpg)$/).filter((f) => !UNUSED.includes(f)),
}
