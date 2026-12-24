/**
 * 网页试玩版用的抖音运行环境替身：把 Taro 组件和用到的几个接口换成浏览器自带的能力。
 * 只服务 build-preview.mjs，正式包里没有这个文件。页面代码（opencard/src、src）原样使用。
 */
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react'

type Props = {
  className?: string
  style?: CSSProperties
  children?: ReactNode
  ariaLabel?: string
  id?: string
  onClick?: (e: unknown) => void
}

export const View = ({ className, style, children, ariaLabel, id, onClick }: Props) => (
  <div id={id} className={className} style={style} aria-label={ariaLabel} role={onClick ? 'button' : undefined} onClick={onClick}>
    {children}
  </div>
)

export const Text = ({ className, style, children }: Props) => (
  <span className={className} style={{ display: 'block', ...style }}>
    {children}
  </span>
)

const FIT: Record<string, CSSProperties['objectFit']> = { scaleToFill: 'fill', aspectFit: 'contain', aspectFill: 'cover', center: 'none' }

export const Image = ({ className, style, src, mode = 'scaleToFill' }: Props & { src: string; mode?: string }) => (
  <div className={className} style={style}>
    <img src={src} alt="" draggable={false} style={{ display: 'block', width: '100%', height: '100%', objectFit: FIT[mode] }} />
  </div>
)

type TouchProps = Props & Record<'onTouchStart' | 'onTouchMove' | 'onTouchEnd' | 'onTouchCancel', ((e: unknown) => void) | undefined>

/** 触摸事件和小程序一致；鼠标也翻译成一根手指，方便在电脑上点 */
export const Canvas = ({ className, style, id, ...on }: TouchProps) => {
  const ref = useRef<HTMLCanvasElement | null>(null)
  const handlers = useRef(on)
  handlers.current = on
  useEffect(() => {
    const el = ref.current
    if (!el) return undefined
    const emit = (name: keyof typeof on, list: { identifier: number; clientX: number; clientY: number }[]) => {
      const box = el.getBoundingClientRect()
      const changedTouches = list.map((t) => ({ identifier: t.identifier, x: t.clientX - box.left, y: t.clientY - box.top }))
      handlers.current[name]?.({ changedTouches, touches: changedTouches })
    }
    const pairs = { touchstart: 'onTouchStart', touchmove: 'onTouchMove', touchend: 'onTouchEnd', touchcancel: 'onTouchCancel' } as const
    const touch = (e: TouchEvent) => {
      e.preventDefault()
      emit(pairs[e.type as keyof typeof pairs], Array.from(e.changedTouches))
    }
    const mouse = (name: keyof typeof on) => (e: MouseEvent) => emit(name, [{ identifier: 0, clientX: e.clientX, clientY: e.clientY }])
    const down = mouse('onTouchStart')
    const move = mouse('onTouchMove')
    const up = mouse('onTouchEnd')
    Object.keys(pairs).forEach((type) => el.addEventListener(type as 'touchstart', touch, { passive: false }))
    el.addEventListener('mousedown', down)
    el.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
    return () => {
      Object.keys(pairs).forEach((type) => el.removeEventListener(type as 'touchstart', touch))
      el.removeEventListener('mousedown', down)
      el.removeEventListener('mousemove', move)
      window.removeEventListener('mouseup', up)
    }
  }, [])
  const attach = (el: HTMLCanvasElement | null) => {
    ref.current = el
    if (el) Object.assign(el, {
      createImage: () => new window.Image(),
      requestAnimationFrame: (fn: () => void) => window.requestAnimationFrame(fn),
    })
  }
  return <canvas ref={attach} id={id} className={className} style={style} />
}

// ---- 页面生命周期：试玩页挂载后算“显示”，切走标签页算“隐藏” ----
const useLatest = <T,>(fn: T) => {
  const ref = useRef(fn)
  ref.current = fn
  return ref
}

/** 外层试玩页用这两个接口接住卡片的跳转 */
let landingQuery: Record<string, string> = {}
export const setLandingPath = (path: string) => {
  landingQuery = Object.fromEntries(new URLSearchParams(path.split('?')[1] ?? ''))
}
let openLanding: (path: string) => void = () => undefined
export const onNavigate = (fn: (path: string) => void) => {
  openLanding = fn
}

export function useLoad(fn: (query: Record<string, string>) => void) {
  const done = useRef(false)
  if (done.current) return
  done.current = true
  fn(landingQuery)
}

export function useReady(fn: () => void) {
  const latest = useLatest(fn)
  useEffect(() => latest.current(), [latest])
}

function useVisibility(fn: () => void, state: DocumentVisibilityState, first: boolean) {
  const latest = useLatest(fn)
  useEffect(() => {
    if (first) latest.current()
    const on = () => {
      if (document.visibilityState === state) latest.current()
    }
    document.addEventListener('visibilitychange', on)
    return () => document.removeEventListener('visibilitychange', on)
  }, [latest, state, first])
}
export const useDidShow = (fn: () => void) => useVisibility(fn, 'visible', true)
export const useDidHide = (fn: () => void) => useVisibility(fn, 'hidden', false)
export const useUnload = (fn: () => void) => {
  const latest = useLatest(fn)
  useEffect(() => () => latest.current(), [latest])
}
export const useShareAppMessage = () => undefined

// ---- 接口 ----
function createSelectorQuery() {
  const jobs: (() => unknown)[] = []
  let selector = ''
  const query = {
    select(s: string) {
      selector = s
      return query
    },
    fields(_: unknown, cb?: (res: unknown) => void) {
      const s = selector
      jobs.push(() => {
        const node = document.querySelector(s)
        const box = node?.getBoundingClientRect()
        const res = node && box ? { node, width: box.width, height: box.height } : null
        cb?.(res)
        return res
      })
      return query
    },
    boundingClientRect(cb?: (res: unknown) => void) {
      const s = selector
      jobs.push(() => {
        const box = document.querySelector(s)?.getBoundingClientRect() ?? null
        cb?.(box)
        return box
      })
      return query
    },
    exec(cb?: (res: unknown[]) => void) {
      requestAnimationFrame(() => {
        const res = jobs.map((job) => job())
        cb?.(res)
      })
    },
  }
  return query
}

const memory = new Map<string, unknown>()
const Taro = {
  createSelectorQuery,
  getStorageSync(key: string) {
    try {
      const raw = localStorage.getItem(`catdog-card:${key}`)
      return raw === null ? (memory.get(key) ?? '') : JSON.parse(raw)
    } catch {
      return memory.get(key) ?? ''
    }
  },
  setStorageSync(key: string, value: unknown) {
    memory.set(key, value)
    try {
      localStorage.setItem(`catdog-card:${key}`, JSON.stringify(value))
    } catch {
      /* 浏览器禁用了存储时只记在内存里 */
    }
  },
  getSystemInfoSync: () => ({ windowWidth: window.innerWidth, windowHeight: window.innerHeight, pixelRatio: window.devicePixelRatio || 1 }),
  vibrateShort: () => Promise.resolve(),
}
export default Taro

export function useCardTaro(fn: (taro: typeof Taro) => void) {
  const latest = useLatest(fn)
  useEffect(() => latest.current(Taro), [latest])
}

export function navigateToMiniProgram(_taro: unknown, { path }: { path: string }) {
  openLanding(path)
  return Promise.resolve({ errMsg: 'navigateToMiniProgram:ok' })
}

/** 落地页的顶部避让：试玩页右上角只有一个关闭胶囊，高度是固定的 */
export const useCustomNavLayout = () => ({ paddingTop: 52 })
