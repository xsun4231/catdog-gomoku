import { createCatDogGomoku } from './game/game-core.js';
import { PetArt } from './game/pets.js';
import { createCloud } from './cloud.js';
import { Sfx } from './sfx-player.js';
import { createTable } from './table.js';

const ready = dy.deferFeedReady();
const canvas = document.getElementById('game');
const KEYS = ['ai-progress', 'streak', 'streak-top', 'zoom-tip'];
const FIRST_LOOK = 1500;

const data = {};
const early = [];
let savedGame = null, cloudIn = false, greeted = false;
let visible = false, area = null;
let imagesLeft = 0, bootAt = performance.now(), readySent = false;
let raf = null, tick = null;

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
    if (savedGame) game.resumeGame(savedGame.moves, savedGame.undoLeft);
  },
);

const goodGame = g => !!g && Array.isArray(g.moves) && g.moves.length > 0 && g.moves.length < 225 &&
  g.moves.every(m => Array.isArray(m) && m.length === 2 && m.every(v => Number.isInteger(v) && v >= 0 && v < 15));

const host = {
  insets(W, H) {
    const s = area && (area.safeArea || area);
    const top = s && s.top > 0 && s.top < H * 0.3 ? s.top : 0;
    const bottom = s && s.bottom > H * 0.7 && s.bottom < H ? H - s.bottom : 0;
    return { top: Math.max(top, Math.min(80, H * 0.11)), bottom: Math.max(bottom, Math.min(110, H * 0.13)) };
  },
};

const game = createCatDogGomoku({
  canvas,
  ctx: canvas.getContext('2d'),
  now: () => performance.now(),
  size: () => ({ w: window.innerWidth, h: window.innerHeight, dpr: Math.min(window.devicePixelRatio || 1, 2) }),
  store,
  font: 'CatDog,"Microsoft YaHei","PingFang SC",sans-serif',
  view: createTable(host),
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
  haptic() {},
  onResult(winner) { if (!cloudIn) early.push(winner); },
  onChange(moves, winner, state) {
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
    if (!readySent && (!imagesLeft || performance.now() - bootAt > FIRST_LOOK)) {
      readySent = true;
      ready();
      Sfx.load();
      void cloud.start();
    }
  });
}

function spot(e) {
  const r = canvas.getBoundingClientRect();
  return r.width > 0 ? [(e.clientX - r.left) * window.innerWidth / r.width, (e.clientY - r.top) * window.innerHeight / r.height] : null;
}

canvas.addEventListener('pointerdown', e => {
  const p = spot(e);
  if (!p || !visible || e.button > 0) return;
  game.onPress(p[0], p[1], e.pointerId);
  if (!greeted) { greeted = true; Sfx.hello(); }
});
canvas.addEventListener('pointermove', e => {
  const p = spot(e);
  if (!p || !visible) return;
  if (e.buttons) game.onMove(p[0], p[1], e.pointerId); else if (e.pointerType !== 'touch') game.onHover(p[0], p[1]);
});
canvas.addEventListener('pointerup', e => {
  const p = spot(e);
  if (p) game.onRelease(p[0], p[1], e.pointerType === 'touch', e.pointerId); else game.onCancel(e.pointerId);
});
canvas.addEventListener('pointercancel', e => game.onCancel(e.pointerId));
canvas.addEventListener('wheel', e => {
  const p = spot(e);
  if (!p || !visible) return;
  e.preventDefault();
  game.onWheel(p[0], p[1], e.deltaY);
}, { passive: false });

function setArea(next) {
  if (!next) return;
  area = next;
  game.layout();
}
if (typeof dy.getSafeArea === 'function') Promise.resolve(dy.getSafeArea()).then(setArea).catch(error => console.warn('安全区没有读到', error));
if (typeof dy.onSafeAreaChange === 'function') dy.onSafeAreaChange(setArea);
window.addEventListener('resize', () => { if (window.innerWidth > 0 && window.innerHeight > 0) game.layout(); });

const face = new FontFace('CatDog', 'url(fonts/CatDog-Bold.ttf)', { weight: '700' });
face.load().then(f => document.fonts.add(f)).catch(error => console.warn('字体没有加载出来', error));

dy.onLifecycleChange(state => {
  const was = visible;
  visible = state.visible !== false && state.type !== 'hide';
  Sfx.setVisible(visible);
  if (!visible) {
    if (raf !== null) cancelAnimationFrame(raf);
    raf = null;
    if (was) game.suspend();
    return;
  }
  if (!was) game.resume();
  if (state.type === 'show') void cloud.start();
  loop();
});
