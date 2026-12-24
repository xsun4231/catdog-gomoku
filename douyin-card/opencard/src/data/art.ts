import cat1 from '@/assets/cat1.webp'
import cat2 from '@/assets/cat2.webp'
import cat3 from '@/assets/cat3.webp'
import cat4 from '@/assets/cat4.webp'
import cat5 from '@/assets/cat5.webp'
import dog1 from '@/assets/dog1.webp'
import dog2 from '@/assets/dog2.webp'
import dog3 from '@/assets/dog3.webp'
import dog4 from '@/assets/dog4.webp'
import dog5 from '@/assets/dog5.webp'
import grass from '@/assets/grass.webp'
import headCat from '@/assets/head_cat.webp'
import headDog from '@/assets/head_dog.webp'
import winCat from '@/assets/win_cat.webp'
import winDog from '@/assets/win_dog.webp'
import winDraw from '@/assets/win_draw.webp'

/**
 * 卡片用到的图。现在随包；抖音工程建好、图片转存之后，把这里换成平台返回的 https 地址即可
 * （随包的图超过 4KB 时平台会给性能提醒）。
 */
export const GRASS = grass
export const HEADS = { cat: headCat, dog: headDog }
export const RESULT_ART = { cat: winCat, dog: winDog, draw: winDraw }

type Sprite = { src: string; left: string; top: string; width: string; height: string }

/** 每个品种：图、宽高比、脸宽占图宽的比例（猫的胡须伸在脸外面）。数字来自 art/sizes.json */
const META: [string, number, number][][] = [
  [
    [cat1, 300 / 220, 0.863],
    [cat2, 300 / 240, 0.856],
    [cat3, 300 / 239, 0.839],
    [cat4, 300 / 234, 0.926],
    [cat5, 300 / 280, 0.967],
  ],
  [
    [dog1, 300 / 239, 0.995],
    [dog2, 300 / 289, 0.994],
    [dog3, 300 / 290, 0.991],
    [dog4, 300 / 212, 0.989],
    [dog5, 300 / 270, 0.975],
  ],
]

/** 脸最宽、最高占格子的比例，和 game-core.js 的 FACE_W、FACE_H 一致 */
const FACE_WIDTH = 0.84
const FACE_HEIGHT = 0.78
const pct = (v: number) => `${(v * 100).toFixed(2)}%`

/** 每个头居中放在格子里，单位是格子边长的百分比 */
export const SPRITES: Sprite[][] = META.map((breeds) =>
  breeds.map(([src, ratio, face]) => {
    const width = Math.min(FACE_WIDTH / face, FACE_HEIGHT * ratio)
    const height = width / ratio
    return { src, left: pct((1 - width) / 2), top: pct((1 - height) / 2), width: pct(width), height: pct(height) }
  }),
)
