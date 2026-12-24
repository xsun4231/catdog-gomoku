import Taro from '@tarojs/taro'
import { SFX_CLIPS } from '@/game/sfx-clips'

type ClipName = keyof typeof SFX_CLIPS

const CAT = 1
const DOG = 2

/**
 * 抖音小程序没有 Web Audio，用录好的短音效代替 sfx.js，对外的方法和它一样。
 * 音频只能播本地临时文件或白名单里的网络地址，所以第一次用到时把随包的 mp3 写进用户目录再播。
 */
export function createClipSound() {
  const players = new Map<ClipName, Taro.InnerAudioContext>()
  let muted = false

  const player = (name: ClipName) => {
    let audio = players.get(name)
    if (audio) return audio
    const file = `${Taro.env.USER_DATA_PATH}/catdog-${name}.mp3`
    Taro.getFileSystemManager().writeFileSync(file, SFX_CLIPS[name], 'base64')
    audio = Taro.createInnerAudioContext()
    audio.src = file
    audio.onError((error) => console.warn('[catdog-gomoku] sound failed', name, error))
    players.set(name, audio)
    return audio
  }

  const play = (name: ClipName) => {
    if (muted) return
    try {
      const audio = player(name)
      audio.stop()
      audio.play()
    } catch (error) {
      console.warn('[catdog-gomoku] sound failed', name, error)
    }
  }

  const tierOf = (tier: number) => Math.max(1, Math.min(5, tier))
  const stopAll = () => players.forEach((audio) => audio.stop())

  return {
    setMuted(value: boolean) {
      muted = value
      if (muted) stopAll()
    },
    isMuted: () => muted,
    unlock: () => undefined,
    greet: () => play('greet'),
    place: (kind: number, tier: number) => play(`${kind === CAT ? 'cat' : 'dog'}${tierOf(tier)}` as ClipName),
    tierUp: (tier: number) => play(`up${Math.max(3, tierOf(tier))}` as ClipName),
    win: (kind: number, delay = 0) => {
      const name = kind === CAT ? 'winCat' : kind === DOG ? 'winDog' : 'winDraw'
      setTimeout(() => play(name), delay * 1000)
    },
    stopAll,
    destroy() {
      players.forEach((audio) => audio.destroy())
      players.clear()
    },
  }
}
