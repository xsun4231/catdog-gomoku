import { ART_URLS } from '@/data/art-urls'

const url = (name: string) => ART_URLS[`${name}.webp`]

export const GRASS = url('grass')
export const HEADS = { cat: url('head_cat'), dog: url('head_dog') }
export const RESULT_ART = { cat: url('win_cat'), dog: url('win_dog'), draw: url('win_draw') }

type Sprite = { src: string; left: string; top: string; width: string; height: string }

/** 每个品种：图、宽高比、脸宽占图宽的比例（猫的胡须伸在脸外面）。数字来自 art/sizes.json */
const META: [string, number, number][][] = [
  [
    ['cat1', 300 / 220, 0.863],
    ['cat2', 300 / 240, 0.856],
    ['cat3', 300 / 239, 0.839],
    ['cat4', 300 / 234, 0.926],
    ['cat5', 300 / 280, 0.967],
  ],
  [
    ['dog1', 300 / 239, 0.995],
    ['dog2', 300 / 289, 0.994],
    ['dog3', 300 / 290, 0.991],
    ['dog4', 300 / 212, 0.989],
    ['dog5', 300 / 270, 0.975],
  ],
]

/** 脸最宽、最高占格子的比例，和 game-core.js 的 FACE_W、FACE_H 一致 */
const FACE_WIDTH = 0.84
const FACE_HEIGHT = 0.78
const pct = (v: number) => `${(v * 100).toFixed(2)}%`

/** 每个头居中放在格子里，单位是格子边长的百分比 */
export const SPRITES: Sprite[][] = META.map((breeds) =>
  breeds.map(([name, ratio, face]) => {
    const width = Math.min(FACE_WIDTH / face, FACE_HEIGHT * ratio)
    const height = width / ratio
    return { src: url(name), left: pct((1 - width) / 2), top: pct((1 - height) / 2), width: pct(width), height: pct(height) }
  }),
)

/** 棋子会在下棋途中换品种，换之前就要把图取回来，不然会闪一下空白 */
export const PRELOAD = [...SPRITES.flat().map((s) => s.src), RESULT_ART.cat, RESULT_ART.dog]
