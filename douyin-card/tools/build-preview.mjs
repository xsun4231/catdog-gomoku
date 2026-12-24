/**
 * 生成兴趣卡的网页试玩版：外层是模拟的信息流，里面跑卡片页和落地页的正式代码。
 * 用法：node douyin-card/tools/build-preview.mjs [输出目录，默认 douyin-card/dist-web]
 * 只把 Taro 和跳转接口换成 tools/preview/runtime.tsx 里的替身，页面、玩法、美术都和正式包一致。
 */
import { createRequire } from 'node:module'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const CARD = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const OUT = path.resolve(process.argv[2] ?? path.join(CARD, 'dist-web'))
const HERE = path.join(CARD, 'tools', 'preview')

// esbuild 是 Taro 工具链自带的，不另外声明依赖
const store = path.join(CARD, 'node_modules', '.pnpm')
const found = fs.readdirSync(store).filter((d) => d.startsWith('esbuild@')).sort().pop()
if (!found) throw new Error('先在 douyin-card/ 里装依赖：pnpm install')
const esbuild = createRequire(import.meta.url)(path.join(store, found, 'node_modules', 'esbuild'))

const runtime = path.join(HERE, 'runtime.tsx')
const SHIMMED = /^(@tarojs\/(components|taro)|@open-dy\/vibecoding-sdk-opencard\/.*|@\/hooks\/use-custom-nav-layout)$/

fs.rmSync(OUT, { recursive: true, force: true })
fs.mkdirSync(OUT, { recursive: true })
await esbuild.build({
  entryPoints: [path.join(HERE, 'main.tsx')],
  bundle: true,
  minify: true,
  charset: 'utf8',
  format: 'iife',
  target: 'es2019',
  jsx: 'automatic',
  outdir: OUT,
  define: { APP_ID: '""', 'process.env.NODE_ENV': '"production"' },
  loader: { '.png': 'file', '.jpg': 'file', '.webp': 'file' },
  assetNames: 'art/[name]-[hash]',
  nodePaths: [path.join(CARD, 'node_modules')],
  // 卡片和落地页各装了一份 React，合在一页里只能用同一份
  alias: { react: path.join(CARD, 'node_modules', 'react'), 'react-dom': path.join(CARD, 'node_modules', 'react-dom') },
  plugins: [
    {
      name: 'taro-shim',
      setup(build) {
        build.onResolve({ filter: SHIMMED }, () => ({ path: runtime }))
        // 卡片和落地页各有自己的 @/ 目录，看是谁在引用
        build.onResolve({ filter: /^@\// }, (args) => {
          const root = args.importer.startsWith(path.join(CARD, 'opencard')) ? path.join(CARD, 'opencard', 'src') : path.join(CARD, 'src')
          return build.resolve(`./${args.path.slice(2)}`, { resolveDir: root, kind: args.kind })
        })
      },
    },
  ],
})
// 卡片的主题变量在 app.css 里；page 选择器只有小程序认识
const theme = fs.readFileSync(path.join(CARD, 'opencard', 'src', 'app.css'), 'utf8').replace(/^page\s*\{[^}]*\}\s*/m, '')
fs.appendFileSync(path.join(OUT, 'main.css'), theme)

const feed = JSON.parse(fs.readFileSync(path.join(CARD, 'feed', 'feed-card.json'), 'utf8'))
const fill = {
  TITLE: feed.RecommendReasonPrefix + feed.RecommendReasonSuffix,
  BUTTON: feed.Button,
  COLOR: feed.PrimaryColor,
}
const html = fs.readFileSync(path.join(HERE, 'index.html'), 'utf8').replace(/\{\{(\w+)\}\}/g, (_, key) => fill[key])
fs.writeFileSync(path.join(OUT, 'index.html'), html)
console.log(OUT)
