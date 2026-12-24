import { Canvas, Text, View } from '@tarojs/components'
import Taro, { useDidHide, useDidShow, useLoad, useReady, useShareAppMessage, useUnload } from '@tarojs/taro'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useCustomNavLayout } from '@/hooks/use-custom-nav-layout'
import { loadArt } from '@/lib/art-loader'
import { createStage, type Surface } from '@/lib/gomoku-stage'
import { openingMoves } from '@/lib/handoff'
import './index.css'

const CANVAS_ID = 'gomoku-canvas'
const RETRY_LIMIT = 12
const RETRY_DELAY = 120

type CanvasTouch = { identifier: number; x?: number; y?: number; clientX?: number; clientY?: number }
type CanvasTouchEvent = { changedTouches?: CanvasTouch[] }

/**
 * 完整版 15×15：整页是一块画布，界面由共用的 game-core.js 画。从兴趣卡进来时接着卡片上的那一局。
 * 背景要铺到状态栏后面，所以画布脱离文档流铺满整页，导航栏的高度另外交给游戏自己避开。
 */
export default function Index() {
  const { paddingTop } = useCustomNavLayout()
  const safeTopRef = useRef(paddingTop)
  const startRef = useRef<ReturnType<typeof openingMoves>>({ moves: [], opening: 0 })
  const stageRef = useRef<ReturnType<typeof createStage> | null>(null)
  const readyRef = useRef(false)
  const visibleRef = useRef(true)
  const queryRef = useRef(0)
  const timerRef = useRef<ReturnType<typeof setTimeout>>()
  const [status, setStatus] = useState<'loading' | 'playing' | 'failed'>('loading')

  useLoad((options: Record<string, string | undefined>) => {
    startRef.current = openingMoves(options?.m)
  })

  /** 每次页面显示都重新取一次画布：隐藏期间宿主可能换掉节点 */
  const attach = useCallback((attempt = 0) => {
    const id = attempt ? queryRef.current : queryRef.current + 1
    queryRef.current = id
    const query = Taro.createSelectorQuery()
    query.select(`#${CANVAS_ID}`).fields({ node: true, size: true })
    query.exec((res: unknown[]) => {
      if (id !== queryRef.current || !visibleRef.current) return
      const info = res?.[0] as { node?: Surface['canvas']; width?: number; height?: number } | null
      const ctx = info?.node?.getContext('2d')
      if (!info?.node || !ctx || !info.width || !info.height) {
        if (attempt < RETRY_LIMIT) timerRef.current = setTimeout(() => attach(attempt + 1), RETRY_DELAY)
        else {
          console.error('[catdog-gomoku] canvas not found')
          setStatus('failed')
        }
        return
      }
      const surface: Surface = { canvas: info.node, ctx, width: info.width, height: info.height }
      if (stageRef.current) {
        stageRef.current.show(surface)
        return
      }
      const art = loadArt(info.node)
      art.ready.then(() => {
        if (id !== queryRef.current || !visibleRef.current) return
        stageRef.current = createStage(surface, { ...startRef.current, safeTop: () => safeTopRef.current, art })
        setStatus('playing')
      })
    })
  }, [])

  useReady(() => {
    readyRef.current = true
    attach()
  })

  useDidShow(() => {
    visibleRef.current = true
    if (readyRef.current) attach()
  })

  useDidHide(() => {
    visibleRef.current = false
    clearTimeout(timerRef.current)
    stageRef.current?.hide()
  })

  const retry = () => {
    setStatus('loading')
    attach()
  }

  useUnload(() => {
    queryRef.current += 1
    clearTimeout(timerRef.current)
    stageRef.current?.destroy()
    stageRef.current = null
  })

  useEffect(() => {
    safeTopRef.current = paddingTop
    stageRef.current?.game.layout()
  }, [paddingTop])

  useShareAppMessage(() => ({ title: '黑猫对白狗的五子棋，先连成五只就赢！' }))

  const each = (event: unknown, fn: (x: number, y: number, id: number) => void) => {
    const list = (event as CanvasTouchEvent).changedTouches ?? []
    Array.from(list).forEach((t) => fn(t.x ?? t.clientX ?? 0, t.y ?? t.clientY ?? 0, t.identifier))
  }

  return (
    <View className="gomoku-page" style={{ paddingTop }}>
      <Canvas
        id={CANVAS_ID}
        type="2d"
        disableScroll
        className="gomoku-canvas"
        onTouchStart={(e) => each(e, (x, y, id) => stageRef.current?.game.onPress(x, y, id))}
        onTouchMove={(e) => each(e, (x, y, id) => stageRef.current?.game.onMove(x, y, id))}
        onTouchEnd={(e) => each(e, (x, y, id) => stageRef.current?.game.onRelease(x, y, true, id))}
        onTouchCancel={(e) => each(e, (_x, _y, id) => stageRef.current?.game.onCancel(id))}
      />
      {status === 'playing' ? null : (
        <View className="gomoku-cover" onClick={status === 'failed' ? retry : undefined}>
          <Text className="gomoku-cover-text text-base">{status === 'failed' ? '棋盘没打开，点一下重试' : '猫猫狗狗正在就位…'}</Text>
        </View>
      )}
    </View>
  )
}
