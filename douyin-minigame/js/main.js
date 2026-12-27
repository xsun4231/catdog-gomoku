/*
 * 猫狗五子棋 · 小游戏入口（微信小游戏 / 抖音小游戏共用的平台适配）
 * 游戏本体在 game-core.js，这里只负责把平台的能力接进去：
 *   - 画布：api.createCanvas()（第一次调用得到上屏画布，之后是离屏画布）
 *   - 尺寸 / 顶部避让：窗口信息 + 右上角胶囊按钮的位置
 *   - 本地存储：get/setStorageSync
 *   - 音频：WebAudio 上下文（微信 createWebAudioContext，抖音 getAudioContext）
 *   - 触感：vibrateShort，只在自己落子和分出胜负时触发
 *   - 触摸事件转给游戏核心
 * 用法（各平台的 game.js）：require('./js/main.js')(wx) 或 require('./js/main.js')(tt)
 * 本文件由 build_minigames.py 复制到 wechat-minigame/js 和 douyin-minigame/js，改这里再重新同步。
 */
'use strict';

module.exports = function bootMiniGame(api) {
  const PetArt = require('./pets.js');
  const Sfx = require('./sfx.js');
  const createCatDogGomoku = require('./game-core.js').createCatDogGomoku;

  const attempt = (fn, fallback) => { try { const v = fn(); return v == null ? fallback : v; } catch (e) { return fallback; } };
  const has = name => typeof api[name] === 'function';

  // ---- 窗口信息 ----
  function windowInfo() {
    return attempt(() => has('getWindowInfo') ? api.getWindowInfo() : null, null)
      || attempt(() => api.getSystemInfoSync(), null) || {};
  }
  function size() {
    const i = windowInfo();
    return { w: i.windowWidth || i.screenWidth || 375, h: i.windowHeight || i.screenHeight || 667, dpr: i.pixelRatio || 2 };
  }
  // 标题和右上角的重开键要放到胶囊按钮下面
  function safeTop() {
    const i = windowInfo(), h = i.windowHeight || i.screenHeight || 667;
    const status = (i.safeArea && i.safeArea.top) || i.statusBarHeight || 0;
    const rect = attempt(() => has('getMenuButtonBoundingClientRect') ? api.getMenuButtonBoundingClientRect() : null, null)
      || attempt(() => has('getMenuButtonLayout') ? api.getMenuButtonLayout() : null, null);
    const bottom = rect && rect.bottom > 0 && rect.bottom < h / 3 ? rect.bottom : status + 40; // 拿不到胶囊位置时按常见高度估
    return bottom + 6;
  }

  // ---- 本地存储 ----
  const store = {
    get(k) { const v = attempt(() => api.getStorageSync(k), null); return v === '' || v == null ? null : String(v); },
    set(k, v) { attempt(() => api.setStorageSync(k, String(v))); },
  };

  function savedMoves() {
    const list = attempt(() => JSON.parse(store.get('moves')), null);
    const ok = Array.isArray(list) && list.length && list.every(m =>
      Array.isArray(m) && m.length === 2 && m.every(v => Number.isInteger(v) && v >= 0 && v < 15));
    return ok ? list : undefined;
  }
  function savedUndoLeft() {
    const n = parseInt(store.get('undo-left'), 10);
    return n >= 0 ? n : undefined;
  }
  function saveMoves(moves, winner, state) {
    store.set('undo-left', state.undoLeft);
    store.set('moves', JSON.stringify(winner ? [] : moves.map(m => [m[0], m[1]])));
  }

  // ---- 音频 ----
  Sfx.useContext(() => has('createWebAudioContext') ? api.createWebAudioContext() : has('getAudioContext') ? api.getAudioContext() : null);

  // ---- 触感 ----
  function haptic(kind) {
    if (!has('vibrateShort')) return;
    attempt(() => api.vibrateShort({ type: kind === 'win' ? 'medium' : 'light', fail() { } }));
  }

  // ---- 时间 / 帧 ----
  const t0 = Date.now();
  const now = typeof performance !== 'undefined' && performance && typeof performance.now === 'function'
    ? () => performance.now() : () => Date.now() - t0;
  const canvas = api.createCanvas(); // 第一块是上屏画布
  const raf = typeof requestAnimationFrame === 'function' ? fn => requestAnimationFrame(fn)
    : typeof canvas.requestAnimationFrame === 'function' ? fn => canvas.requestAnimationFrame(fn)
      : fn => setTimeout(fn, 16);

  const moves = savedMoves();
  const game = createCatDogGomoku({
    canvas,
    ctx: canvas.getContext('2d'),
    now, size, safeTop, store, raf, haptic,
    makeCanvas: () => api.createCanvas(),
    loadImage: (src, done) => { const im = has('createImage') ? api.createImage() : canvas.createImage(); im.onload = done; im.src = src; return im; },
    // 不传 exit：关闭由右上角胶囊按钮负责，所以不画返回键
    moves,
    undoLeft: moves ? savedUndoLeft() : undefined,
    onChange: saveMoves,
    PetArt, Sfx,
  });

  // ---- 触摸 ----
  const each = (e, fn) => { const list = (e && e.changedTouches) || []; for (let i = 0; i < list.length; i++) fn(list[i]); };
  const px = t => t.clientX != null ? t.clientX : t.pageX, py = t => t.clientY != null ? t.clientY : t.pageY;
  api.onTouchStart(e => each(e, t => game.onPress(px(t), py(t), t.identifier)));
  api.onTouchMove(e => each(e, t => game.onMove(px(t), py(t), t.identifier)));
  api.onTouchEnd(e => each(e, t => game.onRelease(px(t), py(t), true, t.identifier)));
  api.onTouchCancel(e => each(e, t => game.onCancel(t.identifier)));

  // ---- 窗口变化（折叠屏、PC 端拖动窗口）、回到前台 ----
  if (has('onWindowResize')) api.onWindowResize(() => game.layout());
  let asleep = false;
  if (has('onHide')) api.onHide(() => { if (asleep) return; asleep = true; game.suspend(); });
  if (has('onShow')) api.onShow(() => { if (!asleep) { game.layout(); return; } asleep = false; game.resume(); });

  // ---- 转发：只开放右上角菜单里的“转发”，游戏里不主动拉起分享 ----
  attempt(() => { if (has('showShareMenu')) api.showShareMenu({}); });
  attempt(() => { if (has('onShareAppMessage')) api.onShareAppMessage(() => ({ title: '黑猫对白狗的五子棋，先连成五只就赢！' })); });

  return game;
};
