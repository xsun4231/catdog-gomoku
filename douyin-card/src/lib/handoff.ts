import Taro from '@tarojs/taro'

/** 一手棋：15×15 棋盘上的列、行 */
export type Move = [number, number]

const SAVE_KEY = 'gomoku-moves'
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

/** 没下完的棋存在本机，下次进来接着下；下完或重开就清掉 */
export function saveMoves(moves: number[][], winner: number): void {
  try {
    Taro.setStorageSync(SAVE_KEY, winner ? [] : moves.map(([x, y]) => [x, y]))
  } catch (error) {
    console.warn('[catdog-gomoku] save moves failed', error)
  }
}

function readSaved(): Move[] {
  try {
    const list = Taro.getStorageSync(SAVE_KEY) as unknown
    if (!Array.isArray(list)) return []
    const ok = list.every((m) => Array.isArray(m) && m.length === 2 && m.every((v) => Number.isInteger(v) && v >= 0 && v < 15))
    return ok ? (list as Move[]) : []
  } catch (error) {
    console.warn('[catdog-gomoku] read moves failed', error)
    return []
  }
}

/**
 * 决定从哪一步开始：
 * - 从卡片进来，就接着卡片上那一局；如果这一局上次已经在大棋盘多下了几手，用下得更远的那份
 * - 直接打开，就接着上次没下完的
 */
export function openingMoves(raw: string | undefined): Move[] {
  const card = parseCardMoves(raw)
  const saved = readSaved()
  const continues = saved.length >= card.length && card.every(([x, y], i) => saved[i][0] === x && saved[i][1] === y)
  return continues ? saved : card
}
