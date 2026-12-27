/**
 * 抖音小程序没有 Web Audio，落地页改放录好的短音效。
 * 这个脚本在 Chromium 里用 sfx.js 原样合成每一种声音，压成 mp3，写进 douyin-card/src/game/sfx-clips.ts。
 * 用法：node tools/douyin/render_sfx.cjs（需要 playwright 和 ffmpeg；改了 sfx.js 之后跑一次）
 */
const { execFileSync } = require('child_process')
const fs = require('fs')
const os = require('os')
const path = require('path')
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright')

const ROOT = path.resolve(__dirname, '../..')
const CARD = path.join(ROOT, 'douyin-card')
const XIAOZHAN = process.argv.includes('--xiaozhan')
const RATE = XIAOZHAN ? 44100 : 32000
const GAIN = 2 // 整体放大：合成的声音峰值只有 0.4，手机外放偏小
const CLIPS = [['greet', 1.7, 's.greet()'], ['winCat', 1.7, 's.win(1)'], ['winDog', 1.7, 's.win(2)'], ['winDraw', 1.1, 's.win(-1)']]
for (const tier of [1, 2, 3, 4, 5]) CLIPS.push([`cat${tier}`, 0.4, `s.place(1, ${tier})`], [`dog${tier}`, 0.5, `s.place(2, ${tier})`])
for (const tier of [3, 4, 5]) CLIPS.push([`up${tier}`, 0.85, `s.tierUp(${tier})`])

;(async () => {
  const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL })
  const page = await browser.newPage()
  await page.goto('about:blank')
  const source = fs.readFileSync(path.join(ROOT, 'sfx.js'), 'utf8')
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sfx-'))
  const lines = []
  for (const [name, seconds, call] of CLIPS) {
    const pcm = await page.evaluate(async ([code, rate, secs, run]) => {
      const ctx = new OfflineAudioContext(1, Math.ceil(rate * secs), rate)
      Object.defineProperty(ctx, 'state', { value: 'running' })
      const scope = {}
      new Function('window', 'module', code)(scope, undefined)
      scope.Sfx.useContext(() => ctx)
      Math.random = () => 0.5
      new Function('s', run)(scope.Sfx)
      return Array.from((await ctx.startRendering()).getChannelData(0))
    }, [source, RATE, seconds, call])
    const raw = path.join(tmp, `${name}.f32`)
    const mp3 = path.join(tmp, `${name}.mp3`)
    fs.writeFileSync(raw, Buffer.from(Float32Array.from(pcm, (v) => v * GAIN).buffer))
    const peak = pcm.reduce((m, v) => Math.max(m, Math.abs(v)), 0)
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', RATE, '-ac', '1', '-i', raw, '-b:a', XIAOZHAN ? '96k' : '48k', mp3])
    const data = fs.readFileSync(mp3)
    console.log(name.padEnd(8), `peak ${peak.toFixed(2)}`, `${data.length} bytes`)
    lines.push(`  ${name}: '${data.toString('base64')}',`)
  }
  await browser.close()
  if (XIAOZHAN) for (const [name] of CLIPS) fs.copyFileSync(path.join(tmp, `${name}.mp3`), path.join(ROOT, 'douyin-xiaozhan/audio', `${name}.mp3`))
  fs.rmSync(tmp, { recursive: true })
  if (XIAOZHAN) return
  fs.writeFileSync(path.join(CARD, 'src/game/sfx-clips.ts'), `// 由 tools/douyin/render_sfx.cjs 从 sfx.js 录制，不要手改。mp3，base64\nexport const SFX_CLIPS = {\n${lines.join('\n')}\n}\n`)
})()
