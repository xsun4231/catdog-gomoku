import Taro from '@tarojs/taro'

/** 一手棋：15×15 棋盘上的列、行 */
export type Move = [number, number]

const SAVE_KEY = 'gomoku-moves'
/** 最近下完的一局：从卡片带着同一局的前半段再进来时，直接看结果，不能反复赢同一局 */
const DONE_KEY = 'gomoku-done'
/** 卡片每局开头自动摆好的手数，和 opencard/src/lib/gomoku.ts 的 OPENING_STONES 一致 */
const CARD_OPENING = 6
/** 卡片上白狗的最高级别，和 opencard/src/pages/index/index.tsx 的 TOP_LEVEL 一致 */
const CARD_TOP_LEVEL = 4
const CARD_SIZE = 9
/** 卡片上的 9×9 就是大棋盘正中间那一块 */
const OFFSET = 3

/** 兴趣卡带来的棋谱：每手两位数字（行 × 9 + 列），黑猫先、轮流下。格式不对就当没有 */
export function parseCardMoves(raw: string | undefined): Move[] {
  if (!raw || raw.length % 2 || !/^\d+$/.test(raw)) return []
  const cells = (raw.match(/\d\d/g) ?? []).map(Number)
  if (cells.some((v) => v >= CARD_SIZE * CARD_SIZE) || new Set(cells).size !== cells.length) return []
  return cells.map((v) => [(v % CARD_SIZE) + OFFSET, Math.floor(v / CARD_SIZE) + OFFSET])
}

/** 一局棋接着下要知道的：opening 是开局自动摆好的手数，不算玩家下的；undoLeft 是还能悔几次，from 是卡片带来的棋谱原文 */
type Progress = { opening: number; undoLeft?: number; level: number; from?: string }
export type Opening = Progress & { moves: Move[] }

/** 没下完的棋存在本机，下次进来接着下；下完或重开就清掉，下完的另外记一份 */
export function saveGame(moves: number[][], winner: number, progress: Progress): void {
  const list = moves.map(([x, y]) => [x, y])
  try {
    Taro.setStorageSync(SAVE_KEY, { ...progress, moves: winner ? [] : list })
    if (winner) Taro.setStorageSync(DONE_KEY, list)
  } catch (error) {
    console.warn('[catdog-gomoku] save moves failed', error)
  }
}

function read(key: string): unknown {
  try {
    return Taro.getStorageSync(key)
  } catch (error) {
    console.warn('[catdog-gomoku] read moves failed', error)
    return null
  }
}

function toMoves(list: unknown): Move[] {
  if (!Array.isArray(list)) return []
  const ok = list.every((m) => Array.isArray(m) && m.length === 2 && m.every((v) => Number.isInteger(v) && v >= 0 && v < 15))
  return ok ? (list as Move[]) : []
}

const toCount = (value: unknown, max: number): number | undefined => {
  const n = typeof value === 'string' && value ? Number(value) : value
  return typeof n === 'number' && Number.isInteger(n) && n >= 0 ? Math.min(max, n) : undefined
}

function readSaved(): Omit<Opening, 'level'> & { level?: number } {
  const raw = read(SAVE_KEY)
  // 早先的版本只存了一串棋谱
  const saved = (Array.isArray(raw) ? { moves: raw } : raw || {}) as Record<string, unknown>
  const moves = toMoves(saved.moves)
  return {
    moves,
    opening: toCount(saved.opening, moves.length) ?? 0,
    undoLeft: toCount(saved.undoLeft, 3),
    level: toCount(saved.level, CARD_TOP_LEVEL),
    from: typeof saved.from === 'string' ? saved.from : undefined,
  }
}

const continues = (long: Move[], start: Move[]) => long.length >= start.length && start.every(([x, y], i) => long[i][0] === x && long[i][1] === y)

/**
 * 决定从哪一步开始：
 * - 直接打开，就接着上次没下完的
 * - 从卡片进来、卡片上没有新的变化（棋谱和上次带来的一样），也接着上次的：在这边悔过棋、下完又开了新局都算数
 * - 卡片上这一局玩家还没下，或者已经在这边下完了，而这边有一局没下完的，就接这边的，免得把它盖掉
 * - 其余的接着卡片上那一局；已经下完了就直接看结果
 * level 是卡片上白狗的级别，大棋盘还没有自己的难度记录时从这一级开始
 */
export function openingOf(params: { m?: string; lv?: string }): Opening {
  const card = parseCardMoves(params.m)
  const { level: savedLevel, ...saved } = readSaved()
  const level = toCount(params.lv, CARD_TOP_LEVEL) ?? savedLevel ?? 0
  const done = toMoves(read(DONE_KEY))
  const finished = continues(done, card)
  const unfinished = saved.moves.length > saved.opening
  const same = saved.moves.length > 0 && (saved.from === params.m || continues(saved.moves, card))
  if (!card.length || same || (unfinished && (finished || card.length <= CARD_OPENING))) return { ...saved, level }
  return { moves: finished ? done : card, opening: CARD_OPENING, level, from: params.m }
}
