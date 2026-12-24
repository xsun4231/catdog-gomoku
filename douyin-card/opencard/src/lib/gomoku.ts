/**
 * 9×9 猫狗快棋的规则和白狗的下法。
 * 规则和评分照搬仓库根目录的 game-core.js（15×15 完整版），只是棋盘换成 9×9、去掉了多步搜索。
 */
export const N = 9
export const CAT = 1
export const DOG = 2

export type Side = 0 | 1 | 2
/** 长度 81，下标 = y * 9 + x */
export type Board = Side[]

const DIRS = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1],
]
const WIN = 1e6
const LINE_SCORE: Record<number, number[]> = {
  4: [0, 6000, 60000],
  3: [0, 400, 5000],
  2: [0, 40, 400],
  1: [0, 4, 20],
}

const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < N && y < N
const other = (side: Side): Side => (side === CAT ? DOG : CAT)

export const emptyBoard = (): Board => new Array<Side>(N * N).fill(0)

/** 经过 pos 的同色连线，按棋盘顺序返回格子下标 */
function runThrough(b: Board, pos: number, dx: number, dy: number): number[] {
  const x = pos % N
  const y = Math.floor(pos / N)
  const side = b[pos]
  const cells = [pos]
  for (let i = x + dx, j = y + dy; inside(i, j) && b[j * N + i] === side; i += dx, j += dy) cells.push(j * N + i)
  for (let i = x - dx, j = y - dy; inside(i, j) && b[j * N + i] === side; i -= dx, j -= dy) cells.unshift(j * N + i)
  return cells
}

/** 棋子的品种 = 它所在的最长同色连线长度（1~5） */
export function tierAt(b: Board, pos: number): number {
  return Math.min(5, Math.max(...DIRS.map(([dx, dy]) => runThrough(b, pos, dx, dy).length)))
}

export function winningLine(b: Board, pos: number): number[] | null {
  for (const [dx, dy] of DIRS) {
    const run = runThrough(b, pos, dx, dy)
    if (run.length >= 5) return run
  }
  return null
}

function scoreAt(b: Board, pos: number, side: Side): number {
  const x = pos % N
  const y = Math.floor(pos / N)
  let total = 0
  for (const [dx, dy] of DIRS) {
    let count = 1
    let open = 0
    for (const s of [1, -1]) {
      let i = x + dx * s
      let j = y + dy * s
      while (inside(i, j) && b[j * N + i] === side) {
        count += 1
        i += dx * s
        j += dy * s
      }
      if (inside(i, j) && b[j * N + i] === 0) open += 1
    }
    total += count >= 5 ? WIN : LINE_SCORE[count][open]
  }
  return total
}

function hasNeighbor(b: Board, pos: number): boolean {
  const x = pos % N
  const y = Math.floor(pos / N)
  for (let j = y - 2; j <= y + 2; j += 1) {
    for (let i = x - 2; i <= x + 2; i += 1) if (inside(i, j) && b[j * N + i]) return true
  }
  return false
}

type Candidate = { pos: number; score: number; win: boolean }

function rankMoves(b: Board, me: Side, defence: number, noise: number): Candidate[] {
  const list: Candidate[] = []
  for (let pos = 0; pos < b.length; pos += 1) {
    if (b[pos] || !hasNeighbor(b, pos)) continue
    const attack = scoreAt(b, pos, me)
    const center = Math.abs((pos % N) - 4) + Math.abs(Math.floor(pos / N) - 4)
    const score = attack * 1.1 + scoreAt(b, pos, other(me)) * defence - center * 0.5 + Math.random() * noise
    list.push({ pos, score, win: attack >= WIN })
  }
  return list.sort((p, q) => q.score - p.score)
}

/** 下一手就能连成两头都空的四只：对方现在不堵，之后就堵不住了 */
export function canOpenFour(b: Board, side: Side): boolean {
  return b.some((v, pos) => v === 0 && scoreAt(b, pos, side) >= LINE_SCORE[4][2])
}

/** 下一手就能连成五只 */
export function canWinNow(b: Board, side: Side): boolean {
  return b.some((v, pos) => v === 0 && scoreAt(b, pos, side) >= WIN)
}

export const MAX_LEVEL = 5
const BLUNDER = [0.42, 0.34, 0.25, 0.17, 0.08, 0]

/** 白狗落子。level 0~5：越低越容易看漏黑猫的连子。棋盘下满时返回 -1 */
export function dogMove(b: Board, level: number): number {
  const lv = Math.max(0, Math.min(MAX_LEVEL, level))
  const list = rankMoves(b, DOG, lv < 5 ? 0.55 + 0.09 * lv : 1, 3)
  if (!list.length) return b.indexOf(0)
  const win = list.find((m) => m.win)
  if (win && Math.random() < (lv <= 1 ? 0.8 : 1)) return win.pos
  if (list.length > 1 && Math.random() < BLUNDER[lv]) {
    return list[1 + Math.floor(Math.random() * Math.min(4, list.length - 1))].pos
  }
  return list[0].pos
}

const OPENING_STONES = 6

/**
 * 开局先摆好 3 只猫 3 只狗，轮到黑猫下：第一眼就有棋可看，一局也更短。
 * 每一手在前几个好点里随机挑；谁都没有连成 3 只、也没有哪一格能一下连成 4 只，才算公平的开局。
 */
export function randomOpening(): number[] {
  for (let tries = 0; tries < 40; tries += 1) {
    const b = emptyBoard()
    const moves: number[] = []
    for (let k = 0; k < OPENING_STONES; k += 1) {
      const side: Side = k % 2 ? DOG : CAT
      const list = rankMoves(b, side, 1, 60)
      const pos = k === 0 ? 30 + Math.floor(Math.random() * 3) + 9 * Math.floor(Math.random() * 3) : list[Math.floor(Math.random() * Math.min(8, list.length))].pos
      b[pos] = side
      moves.push(pos)
    }
    const top = Math.max(...moves.map((pos) => tierAt(b, pos)))
    const lead = rankMoves(b, CAT, 0, 0)[0].score - rankMoves(b, DOG, 0, 0)[0].score
    if (top === 2 && Math.abs(lead) < 500) return moves
  }
  return [40, 41, 31, 49, 48, 32]
}

/** 传给落地页的棋谱：每手两位数字，黑猫先、轮流下 */
export const encodeMoves = (moves: number[]): string => moves.map((pos) => (pos < 10 ? `0${pos}` : `${pos}`)).join('')
