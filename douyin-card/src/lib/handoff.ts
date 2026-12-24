import Taro from '@tarojs/taro'

/** 一手棋：15×15 棋盘上的列、行 */
export type Move = [number, number]

const SAVE_KEY = 'gomoku-moves'
/** 最近下完的一局：从卡片带着同一局的前半段再进来时，直接看结果，不能反复赢同一局 */
const DONE_KEY = 'gomoku-done'
/** 卡片每局开头自动摆好的手数，和 opencard/src/lib/gomoku.ts 的 OPENING_STONES 一致 */
const CARD_OPENING = 6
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

/** 没下完的棋存在本机，下次进来接着下；下完或重开就清掉，下完的另外记一份 */
export function saveMoves(moves: number[][], winner: number): void {
  const list = moves.map(([x, y]) => [x, y])
  try {
    Taro.setStorageSync(SAVE_KEY, winner ? [] : list)
    if (winner) Taro.setStorageSync(DONE_KEY, list)
  } catch (error) {
    console.warn('[catdog-gomoku] save moves failed', error)
  }
}

function readMoves(key: string): Move[] {
  try {
    const list = Taro.getStorageSync(key) as unknown
    if (!Array.isArray(list)) return []
    const ok = list.every((m) => Array.isArray(m) && m.length === 2 && m.every((v) => Number.isInteger(v) && v >= 0 && v < 15))
    return ok ? (list as Move[]) : []
  } catch (error) {
    console.warn('[catdog-gomoku] read moves failed', error)
    return []
  }
}

const continues = (long: Move[], start: Move[]) => long.length >= start.length && start.every(([x, y], i) => long[i][0] === x && long[i][1] === y)

/**
 * 决定从哪一步开始：
 * - 从卡片进来，就接着卡片上那一局；如果这一局上次已经在大棋盘多下了几手，用下得更远的那份；已经下完了就直接看结果
 * - 直接打开，就接着上次没下完的
 * opening 是开局自动摆好的手数，不算玩家下的
 */
export function openingMoves(raw: string | undefined): { moves: Move[]; opening: number } {
  const card = parseCardMoves(raw)
  const saved = readMoves(SAVE_KEY)
  if (!card.length) return { moves: saved, opening: 0 }
  const moves = [saved, readMoves(DONE_KEY)].find((list) => continues(list, card)) ?? card
  return { moves, opening: CARD_OPENING }
}
