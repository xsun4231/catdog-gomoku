// 把卡片图、落地页图和信息流背景传到抖音平台，再把地址写进工程。
// 要在登录了 interest-card-cli 的电脑上、douyin-card/ 已经接上平台项目之后运行：node tools/douyin/transfer-assets.cjs
// 传过的记在 asset-urls.json（按文件内容的指纹），再跑只补没传过和改过的图。加 --write-only 只重写工程里的地址表。
const crypto = require('crypto')
const fs = require('fs')
const path = require('path')
const { execFileSync } = require('child_process')
const { CARD_DIR, LANDING_DIR, BACKGROUND, CARD_FILES, LANDING_FILES } = require('./asset-files.cjs')

const CARD = path.resolve(__dirname, '../../douyin-card')
const TMP = path.join(CARD, '.tmp', 'art')
const MAP = path.join(__dirname, 'asset-urls.json')
const map = fs.existsSync(MAP) ? JSON.parse(fs.readFileSync(MAP, 'utf8')) : {}
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)

function transfer(file) {
  for (let attempt = 1; ; attempt++) {
    let out
    try {
      out = execFileSync('interest-card-cli', ['transfer-file', `.tmp/art/${file}`, '--json'], { cwd: CARD, encoding: 'utf8', shell: true, stdio: ['ignore', 'pipe', 'ignore'] })
    } catch (error) {
      out = String(error.stdout || '')
    }
    const reply = JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1))
    if (reply.ok && reply.data?.url) return reply.data.url
    if (reply.error?.code !== 'CARD_RATE_LIMITED' || attempt === 4) throw new Error(JSON.stringify(reply.error || reply).slice(0, 200))
    sleep(((reply.error.details?.retryAfterSeconds || 3) + 2) * 1000 * attempt)
  }
}

const jobs = [
  ...[...CARD_FILES, BACKGROUND].map((file) => ({ key: `card/${file}`, from: path.join(CARD_DIR, file) })),
  ...LANDING_FILES.map((file) => ({ key: `landing/${file}`, from: path.join(LANDING_DIR, file) })),
]

if (!process.argv.includes('--write-only')) {
  fs.mkdirSync(TMP, { recursive: true })
  for (const { key, from } of jobs) {
    const hash = crypto.createHash('sha256').update(fs.readFileSync(from)).digest('hex').slice(0, 16)
    if (map[key]?.hash === hash) continue
    const name = key.replace('/', '-')
    fs.copyFileSync(from, path.join(TMP, name))
    map[key] = { hash, url: transfer(name) }
    fs.writeFileSync(MAP, `${JSON.stringify(map, null, 1)}\n`)
    console.log(key, map[key].url)
    sleep(1500)
  }
}

const NOTE = '// 平台图片地址，由 tools/douyin/transfer-assets.cjs 写入，不要手改\n'
const missing = jobs.filter(({ key }) => !map[key]).map(({ key }) => key)
const table = (name, group, files) => `${NOTE}export const ${name}: Record<string, string> = {\n${files.map((f) => `  '${f}': '${map[`${group}/${f}`]?.url ?? ''}',\n`).join('')}}\n`
fs.writeFileSync(path.join(CARD, 'opencard/src/data/art-urls.ts'), table('ART_URLS', 'card', CARD_FILES))
fs.writeFileSync(path.join(CARD, 'src/game/art.ts'), table('ART', 'landing', LANDING_FILES))

const feedPath = path.join(CARD, 'feed/feed-card.json')
const feed = JSON.parse(fs.readFileSync(feedPath, 'utf8'))
feed.CardBackgroundUrl = map[`card/${BACKGROUND}`]?.url ?? ''
fs.writeFileSync(feedPath, `${JSON.stringify(feed, null, 2)}\n`)

console.log(`已有地址 ${jobs.length - missing.length}/${jobs.length}`)
if (missing.length) {
  console.log('还没有：', missing.join(' '))
  process.exitCode = 1
}
