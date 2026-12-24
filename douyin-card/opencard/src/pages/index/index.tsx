import { useCallback, useEffect, useRef, useState } from 'react'
import { View, Text, Image } from '@tarojs/components'
import { useCardTaro, useDidShow, useReady } from '@tarojs/taro'
import { navigateToMiniProgram } from '@open-dy/vibecoding-sdk-opencard/interest-card/runtime/opencard'
import { GRASS, HEADS, PRELOAD, RESULT_ART, SPRITES } from '@/data/art'
import {
  CAT,
  DOG,
  N,
  canOpenFour,
  canWinNow,
  dogMove,
  emptyBoard,
  encodeMoves,
  randomOpening,
  tierAt,
  winningLine,
  type Board,
  type Side,
} from '@/lib/gomoku'
import './index.css'

const CELLS = Array.from({ length: N * N }, (_, i) => i)
const LINES = Array.from({ length: N }, (_, i) => i)
const STARS = [20, 24, 40, 56, 60]
const START_LEVEL = 1
const TOP_LEVEL = 4
const DOG_DELAY = 520
const RESULT_DELAY = 1400
const miniAppPreloadAppList = [APP_ID].filter((id) => id.length > 0)

type Winner = 'cat' | 'dog' | 'draw'
type Game = {
  id: number
  moves: number[]
  board: Board
  tiers: number[]
  /** 每只棋子最近一次变化：落子还是换了品种 */
  motion: Record<number, 'drop' | 'pop'>
  opening: number
  winner: Winner | null
  winLine: number[]
}

const unit = 100 / N
const at = (pos: number) => ({ left: `${(pos % N) * unit}%`, top: `${Math.floor(pos / N) * unit}%` })
const sideOf = (index: number): Side => (index % 2 ? DOG : CAT)

function newGame(id: number): Game {
  const moves = randomOpening()
  const board = emptyBoard()
  moves.forEach((pos, i) => {
    board[pos] = sideOf(i)
  })
  const motion: Game['motion'] = {}
  moves.forEach((pos) => {
    motion[pos] = 'drop'
  })
  return {
    id,
    moves,
    board,
    tiers: board.map((v, pos) => (v ? tierAt(board, pos) : 0)),
    motion,
    opening: moves.length,
    winner: null,
    winLine: [],
  }
}

function play(game: Game, pos: number): Game {
  const side = sideOf(game.moves.length)
  const board = game.board.slice()
  board[pos] = side
  const moves = [...game.moves, pos]
  const tiers = board.map((v, i) => (v ? tierAt(board, i) : 0))
  const motion = { ...game.motion, [pos]: 'drop' as const }
  game.tiers.forEach((tier, i) => {
    if (tier && tiers[i] > tier) motion[i] = 'pop'
  })
  const line = winningLine(board, pos)
  let winner: Winner | null = null
  if (line) winner = side === CAT ? 'cat' : 'dog'
  else if (moves.length === N * N) winner = 'draw'
  return { ...game, moves, board, tiers, motion, winner, winLine: line ?? [] }
}

/** full 给中、大档的顶栏，brief 给小档右侧的窄列，warn 是要紧的提醒，用红字 */
function statusOf(game: Game): { full: string; brief: string; warn?: boolean } {
  if (game.winner === 'cat') return { full: '黑猫连成五只！', brief: '赢了' }
  if (game.winner === 'dog') return { full: '白狗连成五只', brief: '输了' }
  if (game.winner === 'draw') return { full: '下满了，平局', brief: '平局' }
  if (sideOf(game.moves.length) === DOG) return { full: '白狗在想…', brief: '在想…' }
  if (canWinNow(game.board, CAT)) return { full: '再来一只就赢！', brief: '快赢了', warn: true }
  if (canWinNow(game.board, DOG)) return { full: '小心，快堵住白狗', brief: '快堵住', warn: true }
  if (canOpenFour(game.board, DOG) && !canOpenFour(game.board, CAT)) return { full: '白狗有三只，堵一头', brief: '堵一头', warn: true }
  return { full: game.moves.length === game.opening ? '连成五只黑猫就赢' : '轮到你了', brief: '轮到你' }
}

const RESULT_TEXT: Record<Winner, { title: string; tip: string }> = {
  cat: { title: '黑猫赢啦', tip: '下一局白狗会更认真' },
  dog: { title: '白狗赢了', tip: '它乐得四脚朝天' },
  draw: { title: '谁也没赢', tip: '去大棋盘分出胜负吧' },
}

/** board 是棋盘边长（px），0 表示还没量到，先撑满 */
type Layout = { tall: boolean; board: number }

/** 竖排时棋盘以外的部分：内边距和边框、比分栏、按钮行，数值和 index.css 一致 */
const CHROME_X = 22
const CHROME_Y = 26 + 52 + 50
/** 抖音右侧的头像、点赞、分享会盖住卡片右边约 32px，棋盘和按钮让开它 */
const HOST_BAR = 24
/** 小档左边窄列的宽度加间距，和 index.css 一致 */
const SIDE_COL = 44 + 7
/** 结算面板里除了图以外的高度，和离棋盘上下边的空隙 */
const PANEL_REST = 138 + 16
const PANEL_TIP = 20

/** 扁的卡片（小档）按钮在左、棋盘在右；其余的上下排，棋盘取宽和高里放得下的较小值 */
function layoutOf(width: number, height: number): Layout {
  if (height / width <= 1.05) return { tall: false, board: Math.floor(Math.min(width - CHROME_X - HOST_BAR - SIDE_COL, height - 26)) }
  return { tall: true, board: Math.floor(Math.min(width - CHROME_X - HOST_BAR, height - CHROME_Y)) }
}

/** 结算图按棋盘大小缩放，棋盘太小时省掉小字，保证面板不会被切掉 */
function panelOf(board: number): { image: { width: string; height: string }; tip: boolean } {
  const tip = board === 0 || board >= 230
  const height = board === 0 ? 100 : Math.max(48, Math.min(136, board - PANEL_REST + (tip ? 0 : PANEL_TIP)))
  return { image: { width: `${Math.round((height * 180) / 136)}px`, height: `${height}px` }, tip }
}

export default function IndexPage() {
  const taroRef = useRef<openCardTaro>()
  const readyRef = useRef(false)
  const shownRef = useRef(false)
  const preloadedRef = useRef(false)
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([])

  const [game, setGame] = useState<Game>(() => newGame(1))
  const [score, setScore] = useState({ cat: 0, dog: 0 })
  const [showResult, setShowResult] = useState(false)
  const [{ tall, board }, setLayout] = useState<Layout>({ tall: true, board: 0 })
  const [preload, setPreload] = useState(false)
  const gameRef = useRef(game)
  const levelRef = useRef(START_LEVEL)

  const preloadLanding = useCallback(() => {
    const taro = taroRef.current
    if (preloadedRef.current || !readyRef.current || !shownRef.current || !taro) return
    preloadedRef.current = true
    if (miniAppPreloadAppList.length === 0 || typeof taro.preloadMiniApp !== 'function') return
    try {
      void Promise.resolve(taro.preloadMiniApp({ appList: miniAppPreloadAppList })).catch(() => undefined)
    } catch (error) {
      console.warn('[catdog-gomoku] preload failed', error)
    }
  }, [])

  /** 默认按抖音里实际的卡片大小（343×436）排，量到真实尺寸再调整 */
  const measure = useCallback(() => {
    const taro = taroRef.current
    if (!taro || typeof taro.createSelectorQuery !== 'function') return
    taro
      .createSelectorQuery()
      .select('.widget-root')
      .boundingClientRect((rect: unknown) => {
        const box = (Array.isArray(rect) ? rect[0] : rect) as { width?: number; height?: number } | null
        if (box?.width && box.height) setLayout(layoutOf(box.width, box.height))
      })
      .exec()
  }, [])

  useCardTaro((taro) => {
    taroRef.current = taro
    preloadLanding()
  })

  useReady(() => {
    readyRef.current = true
    preloadLanding()
    measure()
  })

  useDidShow(() => {
    shownRef.current = true
    preloadLanding()
    measure()
  })

  useEffect(() => {
    const timers = timersRef.current
    // 首屏画完再去取其他品种的图
    const warm = setTimeout(() => setPreload(true), 600)
    return () => {
      clearTimeout(warm)
      timers.forEach(clearTimeout)
    }
  }, [])

  const later = (fn: () => void, ms: number) => {
    timersRef.current.push(setTimeout(fn, ms))
  }

  const commit = (next: Game) => {
    gameRef.current = next
    setGame(next)
    if (!next.winner) return
    if (next.winner === 'cat') {
      levelRef.current = Math.min(TOP_LEVEL, levelRef.current + 1)
      setScore((s) => ({ ...s, cat: s.cat + 1 }))
    } else if (next.winner === 'dog') {
      levelRef.current = Math.max(0, levelRef.current - 1)
      setScore((s) => ({ ...s, dog: s.dog + 1 }))
    }
    later(() => setShowResult(true), RESULT_DELAY)
  }

  const tapCell = (pos: number) => {
    const current = gameRef.current
    if (current.winner || current.board[pos] || sideOf(current.moves.length) !== CAT) return
    const next = play(current, pos)
    commit(next)
    if (next.winner) return
    later(() => {
      const reply = dogMove(gameRef.current.board, levelRef.current)
      if (reply >= 0) commit(play(gameRef.current, reply))
    }, DOG_DELAY)
  }

  const restart = () => {
    timersRef.current.forEach(clearTimeout)
    timersRef.current.length = 0
    gameRef.current = newGame(gameRef.current.id + 1)
    setGame(gameRef.current)
    setShowResult(false)
  }

  const openLanding = () => {
    const taro = taroRef.current
    if (!taro) return
    // 没下完就带着棋谱过去接着下；下完了就让大棋盘自己开局。白狗的级别也带过去，难度接得上
    const now = gameRef.current
    const path = `pages/index/index?lv=${levelRef.current}${now.winner ? '' : `&m=${encodeMoves(now.moves)}`}`
    navigateToMiniProgram(taro, { path })
      .then((res: unknown) => console.log('[catdog-gomoku] open landing', res))
      .catch((error: unknown) => console.error('[catdog-gomoku] open landing failed', error))
  }

  const dogTurn = sideOf(game.moves.length) === DOG
  const status = statusOf(game)
  const last = game.moves[game.moves.length - 1]
  const result = game.winner ?? 'cat'
  const catClass = game.winner === 'cat' || (!game.winner && !dogTurn) ? 'gk-head is-on' : 'gk-head'
  const dogClass = game.winner === 'dog' || (!game.winner && dogTurn) ? 'gk-head is-on' : 'gk-head'
  const panel = panelOf(board)
  const landingText = game.winner ? '去大棋盘玩' : '去大棋盘接着下'

  const players = (
    <View className="gk-players">
      <View className={catClass}>
        <Image className="gk-head-img gk-head-cat" src={HEADS.cat} mode="aspectFit" />
        <Text className="gk-score">{`${score.cat}`}</Text>
      </View>
      <View className="gk-status">
        <Text className={status.warn ? 'gk-status-text is-warn' : 'gk-status-text'}>{tall ? status.full : status.brief}</Text>
      </View>
      <View className={dogClass}>
        <Image className="gk-head-img gk-head-dog" src={HEADS.dog} mode="aspectFit" />
        <Text className="gk-score">{`${score.dog}`}</Text>
      </View>
    </View>
  )

  const actions = (
    <View className="gk-actions">
      <View className="gk-btn gk-btn-ghost" onClick={restart}>
        <Text className="gk-btn-text gk-btn-ghost-text">重开</Text>
      </View>
      <View className="gk-btn gk-btn-main" ariaLabel={landingText} onClick={openLanding}>
        <Text className="gk-btn-text">{tall ? landingText : '大棋盘'}</Text>
      </View>
    </View>
  )

  const stage = (
    <View className="gk-stage">
      <View className="gk-board" style={{ width: board ? `${board}px` : '100%' }}>
        <Image className="gk-grass" src={GRASS} mode="scaleToFill" />
        {LINES.map((i) => (
          <View key={`h${i}`} className="gk-line gk-line-h" style={{ top: `${(i + 0.5) * unit}%` }} />
        ))}
        {LINES.map((i) => (
          <View key={`v${i}`} className="gk-line gk-line-v" style={{ left: `${(i + 0.5) * unit}%` }} />
        ))}
        {STARS.map((pos) => (
          <View key={`s${pos}`} className="gk-cell" style={at(pos)}>
            <View className="gk-star" />
          </View>
        ))}
        {game.winLine.map((pos) => (
          <View key={`w${pos}`} className="gk-cell" style={at(pos)}>
            <View className="gk-glow" />
          </View>
        ))}
        {last === undefined ? null : (
          <View className="gk-cell" style={at(last)}>
            <View className="gk-last" />
          </View>
        )}
        {CELLS.map((pos) => {
          const side = game.board[pos]
          if (!side) return null
          const tier = game.tiers[pos]
          const sprite = SPRITES[side - 1][tier - 1]
          const order = game.moves.indexOf(pos)
          const win = game.winLine.indexOf(pos)
          const delay = win >= 0 ? win * 90 : order < game.opening && game.moves.length === game.opening ? order * 90 : 0
          const motion = win >= 0 ? 'is-win' : `is-${game.motion[pos]}`
          return (
            <View key={`${game.id}-${pos}-${tier}`} className="gk-cell" style={at(pos)}>
              <View className={`gk-pet ${motion}`} style={{ animationDelay: `${delay}ms` }}>
                <Image
                  className="gk-pet-img"
                  src={sprite.src}
                  mode="scaleToFill"
                  style={{ left: sprite.left, top: sprite.top, width: sprite.width, height: sprite.height }}
                />
              </View>
            </View>
          )
        })}
        <View className="gk-taps">
          {CELLS.map((pos) => (
            <View
              key={`t${pos}`}
              className="gk-cell"
              style={at(pos)}
              ariaLabel={`第${Math.floor(pos / N) + 1}行第${(pos % N) + 1}列`}
              onClick={() => tapCell(pos)}
            />
          ))}
        </View>
        {showResult ? (
          <View className="gk-result">
            <View className="gk-panel">
              <Image className="gk-result-img" src={RESULT_ART[result]} mode="aspectFit" style={panel.image} />
              <Text className="gk-result-title">{RESULT_TEXT[result].title}</Text>
              {panel.tip ? <Text className="gk-result-tip">{RESULT_TEXT[result].tip}</Text> : null}
              <View className="gk-btn gk-btn-main gk-again" onClick={restart}>
                <Text className="gk-btn-text">再来一局</Text>
              </View>
            </View>
          </View>
        ) : null}
      </View>
    </View>
  )

  return (
    <View className="widget-root">
      <View
        className={tall ? 'widget-body gk-body is-tall' : 'widget-body gk-body is-side'}
        __lynx_timing_flag="__lynx_timing_actual_fmp"
      >
        {tall ? (
          players
        ) : (
          <View className="gk-col">
            {players}
            {actions}
          </View>
        )}
        {stage}
        {preload ? (
          <View className="gk-preload">
            {PRELOAD.map((src) => (
              <Image key={src} className="gk-preload-img" src={src} mode="scaleToFill" />
            ))}
          </View>
        ) : null}
        {tall ? actions : null}
      </View>
    </View>
  )
}
