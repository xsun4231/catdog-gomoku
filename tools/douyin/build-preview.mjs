/**
 * 生成兴趣卡的网页试玩版：外层是模拟的信息流，里面跑卡片页和落地页的正式代码。
 * 用法：node tools/douyin/build-preview.mjs [输出目录，默认 douyin-card/dist-web]
 * 只把 Taro 和跳转接口换成 preview/runtime.tsx 里的替身、把平台图片地址换成仓库里的原图，页面和玩法都和正式包一致。
 */
import { createRequire } from 'node:module'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const TOOLS = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(TOOLS, '../..')
const CARD = path.join(ROOT, 'douyin-card')
const OUT = path.resolve(process.argv[2] ?? path.join(CARD, 'dist-web'))
const HERE = path.join(TOOLS, 'preview')

// esbuild 是 Taro 工具链自带的，不另外声明依赖
const store = path.join(CARD, 'node_modules', '.pnpm')
const found = fs.readdirSync(store).filter((d) => d.startsWith('esbuild@')).sort().pop()
if (!found) throw new Error('先在 douyin-card/ 里装依赖：pnpm install')
const esbuild = createRequire(import.meta.url)(path.join(store, found, 'node_modules', 'esbuild'))

const runtime = path.join(HERE, 'runtime.tsx')
const SHIMMED = /^(@tarojs\/(components|taro)|@open-dy\/vibecoding-sdk-opencard\/.*|@\/hooks\/use-custom-nav-layout)$/

const { CARD_FILES, LANDING_FILES } = createRequire(import.meta.url)('./asset-files.cjs')
/** 和 transfer-assets.cjs 生成的地址表同样的写法，只是地址换成打包进来的原图 */
const localTable = (name, dir, files) =>
  [...files.map((f, i) => `import f${i} from ${JSON.stringify(path.join(dir, f))}`), `export const ${name} = { ${files.map((f, i) => `'${f}': f${i}`).join(', ')} }`].join('\n')
const TABLES = {
  '@/data/art-urls': localTable('ART_URLS', path.join(TOOLS, 'card-art'), CARD_FILES),
  '@/game/art': localTable('ART', path.join(ROOT, 'art'), LANDING_FILES),
}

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
        build.onResolve({ filter: /^@\/(data\/art-urls|game\/art)$/ }, (args) => ({ path: args.path, namespace: 'local-art' }))
        build.onLoad({ filter: /.*/, namespace: 'local-art' }, (args) => ({ contents: TABLES[args.path], resolveDir: ROOT, loader: 'js' }))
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
