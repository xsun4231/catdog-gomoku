import { createCatDogGomoku } from './game/game-core.js';
import { PetArt } from './game/pets.js';
import { createCloud } from './cloud.js';
import { Sfx } from './sfx-player.js';
import { createFeed } from './scenes/feed.js';

const ready = dy.deferFeedReady();
const canvas = document.getElementById('game');
const KEYS = ['ai-progress', 'streak', 'streak-top', 'zoom-tip'];
const FIRST_LOOK = 1500;
const TAP_TIME = 750;

const data = {};
const early = [];
let savedGame = null, cloudIn = false;
let scene = null, visible = false, detail = null, detailLoad = null, entering = false, greeted = false;
let imagesLeft = 0, bootAt = performance.now(), readySent = false;
let raf = null, tick = null, press = null, sizeKey = '';

const store = {
  get: k => k in data ? data[k] : null,
  set(k, v) { data[k] = String(v); cloud.changed(); },
};

const cloud = createCloud(
  () => ({ v: 1, data: { ...data }, game: savedGame }),
  record => {
    cloudIn = true;
    if (record && record.data) KEYS.forEach(k => { if (typeof record.data[k] === 'string') data[k] = record.data[k]; });
    if (record && !savedGame && goodGame(record.game)) savedGame = record.game;
    game.reloadProgress(early.splice(0));
    if (scene === 'detail') resumeSaved();
  },
);

const goodGame = g => !!g && Array.isArray(g.moves) && g.moves.length > 0 && g.moves.length < 225 &&
  g.moves.every(m => Array.isArray(m) && m.length === 2 && m.every(v => Number.isInteger(v) && v >= 0 && v < 15));

const host = {
  snapshot: null,
  enterDetail() {
    if (entering) return;
    entering = true;
    dy.enterDetail().catch(error => console.warn('进入详情没有成功', error)).finally(() => { entering = false; });
  },
};
const feed = createFeed(host);

const game = createCatDogGomoku({
  canvas,
  ctx: canvas.getContext('2d'),
  now: () => performance.now(),
  size: () => ({ w: window.innerWidth, h: window.innerHeight, dpr: Math.min(window.devicePixelRatio || 1, 2) }),
  store,
  font: 'CatDog,"PingFang SC","Microsoft YaHei",sans-serif',
  view: feed,
  PetArt,
  Sfx,
  makeCanvas: () => document.createElement('canvas'),
  loadImage(src, done) {
    const im = new Image();
    imagesLeft++;
    im.onload = () => { imagesLeft--; done(); };
    im.onerror = () => { imagesLeft--; console.warn('图片没有加载出来 ' + src); };
    im.src = src;
    return im;
  },
  raf(fn) { tick = fn; loop(); },
  haptic() { if (typeof dy.vibrateShort === 'function') dy.vibrateShort({}); },
  onResult(winner) { if (!cloudIn) early.push(winner); },
  onChange(moves, winner, state) {
    if (scene !== 'detail') return;
    savedGame = winner || !moves.length ? null : { moves: moves.map(m => [m[0], m[1]]), undoLeft: state.undoLeft };
    cloud.changed();
  },
});

function loop() {
  if (!visible || raf !== null || !tick) return;
  raf = requestAnimationFrame(() => {
    raf = null;
    if (!visible) return;
    const fn = tick;
    tick = null;
    fn();
    if (!readySent && scene && (!imagesLeft || performance.now() - bootAt > FIRST_LOOK)) {
      readySent = true;
      ready();
      setTimeout(afterReady, 0);
    }
  });
}

function afterReady() {
  Sfx.load();
  void cloud.start();
  if (scene === 'feed') loadDetail().catch(error => console.warn('大棋盘预加载失败', error));
}

function loadDetail() {
  if (!detailLoad) {
    detailLoad = import('./scenes/detail.js').then(m => { detail = m.createDetail(host); }).catch(error => { detailLoad = null; throw error; });
  }
  return detailLoad;
}

function resumeSaved() {
  if (savedGame) game.resumeGame(savedGame.moves, savedGame.undoLeft);
}

function show(next) {
  if (next === scene) return;
  if (next === 'feed') { scene = next; press = null; game.setView(feed); return; }
  loadDetail().then(() => {
    if (wanted !== 'detail') return;
    scene = 'detail';
    press = null;
    game.setView(detail);
    resumeSaved();
    if (!greeted) { greeted = true; Sfx.hello(); }
  }).catch(error => {
    console.warn('大棋盘没有加载出来，马上再试', error);
    setTimeout(() => { if (wanted === 'detail') show('detail'); }, 1000);
  });
}

function relayout() {
  const s = host.snapshot;
  const key = JSON.stringify([window.innerWidth, window.innerHeight, window.devicePixelRatio, s && s.safeArea, s && s.avoidAreas]);
  if (key === sizeKey) return;
  sizeKey = key;
  game.layout();
}

function spot(e) {
  const r = canvas.getBoundingClientRect();
  return r.width > 0 ? [(e.clientX - r.left) * window.innerWidth / r.width, (e.clientY - r.top) * window.innerHeight / r.height] : null;
}

canvas.addEventListener('pointerdown', e => {
  const p = spot(e);
  if (!p || !visible) return;
  if (scene === 'feed') {
    if (press !== null) return;
    press = { id: e.pointerId, at: e.timeStamp };
  }
  game.onPress(p[0], p[1], e.pointerId);
});
canvas.addEventListener('pointermove', e => {
  const p = spot(e);
  if (p && scene === 'detail') game.onMove(p[0], p[1], e.pointerId);
});
canvas.addEventListener('pointerup', e => {
  const p = spot(e);
  if (scene === 'feed') {
    if (!press || press.id !== e.pointerId) return;
    const held = e.timeStamp - press.at > TAP_TIME;
    press = null;
    if (held) { game.onCancel(e.pointerId); return; }
  }
  if (p) game.onRelease(p[0], p[1], true, e.pointerId); else game.onCancel(e.pointerId);
});
canvas.addEventListener('pointercancel', e => {
  if (press && press.id === e.pointerId) press = null;
  game.onCancel(e.pointerId);
});

let wanted = 'feed';
const watch = dy.watchSafeArea(next => { host.snapshot = next; relayout(); });
window.addEventListener('resize', () => {
  if (!watch.supportsChanges) host.snapshot = dy.refreshSafeArea();
  relayout();
});
window.addEventListener('pagehide', e => { if (!e.persisted) watch.unsubscribe(); });

const face = new FontFace('CatDog', 'url(fonts/CatDog-Bold.ttf)', { weight: '700' });
face.load().then(f => document.fonts.add(f)).catch(error => console.warn('字体没有加载出来', error));

dy.onLifecycleChange(state => {
  const was = visible;
  visible = state.visible;
  Sfx.setVisible(visible);
  if (!visible) {
    press = null;
    if (raf !== null) cancelAnimationFrame(raf);
    raf = null;
    if (was) game.suspend();
    return;
  }
  wanted = state.scene || 'feed';
  show(wanted);
  if (!was && scene) game.resume();
  if (state.type === 'show') void cloud.start();
  loop();
});
