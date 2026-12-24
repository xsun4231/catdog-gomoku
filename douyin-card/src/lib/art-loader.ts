import { ART } from '@/game/art'

type ImageCanvas = { createImage(): HTMLImageElement }

/** 图没到齐时最多等这么久，超过就先开局，后到的图到了再换上 */
const WAIT_LIMIT = 5000

/**
 * 在一块画布上把落地页的图全部取回来。
 * ready 在全部有结果（成功或失败）或超时后完成；get 供 game-core.js 取图，取不到的由它用代码画。
 */
export function loadArt(canvas: ImageCanvas) {
  const images: Record<string, HTMLImageElement> = {}
  const loaded = new Set<string>()
  const waiting: Record<string, () => void> = {}

  const jobs = Object.keys(ART)
    .filter((name) => ART[name])
    .map(
      (name) =>
        new Promise<void>((resolve) => {
          const image = canvas.createImage()
          images[name] = image
          image.onload = () => {
            loaded.add(name)
            waiting[name]?.()
            resolve()
          }
          image.onerror = (error) => {
            console.warn('[catdog-gomoku] image failed', name, error)
            resolve()
          }
          image.src = ART[name]
        }),
    )

  return {
    ready: Promise.race([Promise.all(jobs), new Promise((resolve) => setTimeout(resolve, WAIT_LIMIT))]),
    get(name: string, done: () => void): HTMLImageElement | null {
      if (loaded.has(name)) done()
      else waiting[name] = done
      return images[name] ?? null
    },
  }
}

export type Art = ReturnType<typeof loadArt>
