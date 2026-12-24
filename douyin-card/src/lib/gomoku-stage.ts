import Taro from '@tarojs/taro'
import { createCatDogGomoku } from '@/game/game-core.js'
import { PetArt } from '@/game/pets.js'
import { Sfx } from '@/game/sfx.js'
import { loadArt, type Art } from '@/lib/art-loader'
import { createClipSound } from '@/lib/clip-sound'
import { saveGame, type Opening } from '@/lib/handoff'

type CanvasNode = {
  width: number
  height: number
  getContext(type: '2d'): CanvasRenderingContext2D | null
  createImage(): HTMLImageElement
  requestAnimationFrame?: (fn: () => void) => number
}

export type Surface = { canvas: CanvasNode; ctx: CanvasRenderingContext2D; width: number; height: number }

type Game = {
  onPress(x: number, y: number, id: number): void
  onMove(x: number, y: number, id: number): void
  onRelease(x: number, y: number, isTouch: boolean, id: number): void
  onCancel(id: number): void
  layout(): void
  suspend(): void
  resume(surface?: { canvas: CanvasNode; ctx: CanvasRenderingContext2D }): void
}

const store = {
  get(key: string): string | null {
    const value = Taro.getStorageSync(key) as unknown
    return value === '' || value === null || value === undefined ? null : String(value)
  },
  set(key: string, value: string) {
    Taro.setStorageSync(key, value)
  },
}

/**
 * 把共用的游戏核心（仓库根目录 game-core.js）放进落地页的画布里：
 * 接上图片、存储、声音、振动和帧循环，并在页面隐藏时整局暂停、回来接着下。
 */
export function createStage(first: Surface, options: Opening & { safeTop: () => number; art: Art }) {
  let surface = first
  let art = options.art
  let hiddenSince = 0
  let hiddenTotal = 0
  const startedAt = Date.now()
  const hasWebAudio = typeof AudioContext === 'function'
  const clips = hasWebAudio ? null : createClipSound()
  // 改个名字再调用：叫 use 开头会被检查当成 React Hook
  const { useContext: provideAudio } = Sfx
  if (hasWebAudio) provideAudio(() => new AudioContext())

  const game: Game = createCatDogGomoku({
    canvas: surface.canvas,
    ctx: surface.ctx,
    artBase: '',
    PetArt,
    Sfx: clips ?? Sfx,
    store,
    safeTop: options.safeTop,
    moves: options.moves,
    opening: options.opening,
    undoLeft: options.undoLeft,
    startLevel: options.level,
    onChange: (moves: number[][], winner: number, state: { opening: number; undoLeft: number }) =>
      saveGame(moves, winner, { ...state, level: options.level, from: options.from }),
    // 隐藏的时间不算进动画和倒计时
    now: () => (hiddenSince || Date.now()) - startedAt - hiddenTotal,
    size: () => ({ w: surface.width, h: surface.height, dpr: Taro.getSystemInfoSync().pixelRatio || 2 }),
    raf: (fn: () => void) => {
      if (typeof surface.canvas.requestAnimationFrame === 'function') surface.canvas.requestAnimationFrame(fn)
      else setTimeout(fn, 16)
    },
    loadImage: (name: string, done: () => void) => art.get(name, done),
    haptic: (kind: string) => {
      Promise.resolve(Taro.vibrateShort({ type: kind === 'win' ? 'medium' : 'light' })).catch(() => undefined)
    },
  })

  return {
    game,
    hide() {
      if (hiddenSince) return
      game.suspend()
      clips?.stopAll()
      hiddenSince = Date.now()
    },
    show(next: Surface) {
      if (hiddenSince) hiddenTotal += Date.now() - hiddenSince
      hiddenSince = 0
      const replaced = next.canvas !== surface.canvas
      surface = next
      // 画布换了新的，图要在新画布上重新取
      if (replaced) art = loadArt(next.canvas)
      game.resume(replaced ? { canvas: next.canvas, ctx: next.ctx } : undefined)
    },
    destroy() {
      game.suspend()
      clips?.destroy()
    },
  }
}
