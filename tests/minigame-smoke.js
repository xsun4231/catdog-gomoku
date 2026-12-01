// 冒烟测试：用假的 wx / tt 在 Node 里把小游戏入口跑起来，点一下棋盘，确认能落子、能存档、不报错。
// 用法：node tests/minigame-smoke.js wechat   或   node tests/minigame-smoke.js douyin
// 只能证明适配层的调用路径没问题，画面、声音和真机触摸还是要在开发者工具 / 真机上看。
'use strict';
const path = require('path');
const platform = process.argv[2] || 'wechat';
const dir = { wechat: 'wechat-minigame', douyin: 'douyin-minigame' }[platform];
if (!dir) { console.error('unknown platform'); process.exit(2); }

// 什么都能调、什么都能读的假对象（canvas 2d 上下文、音频上下文）
const any = new Proxy(function () { }, {
  get: (t, k) => k === Symbol.toPrimitive ? () => 0 : any,
  apply: () => any, set: () => true,
});
const calls = { vibrate: 0, canvas: 0, audio: 0, set: [] }, handlers = {}, storage = {};
let frames = [];
global.requestAnimationFrame = fn => { frames.push(fn); };
const api = {
  createCanvas() { calls.canvas++; return { width: 0, height: 0, getContext: () => any }; },
  getSystemInfoSync: () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 3, statusBarHeight: 47 }),
  getMenuButtonBoundingClientRect: () => ({ top: 51, bottom: 83, left: 290, right: 377, width: 87, height: 32 }),
  getStorageSync: k => storage[k] == null ? '' : storage[k],
  setStorageSync(k, v) { storage[k] = v; calls.set.push(k); },
  vibrateShort() { calls.vibrate++; },
  onTouchStart(fn) { handlers.start = fn; }, onTouchMove(fn) { handlers.move = fn; },
  onTouchEnd(fn) { handlers.end = fn; }, onTouchCancel(fn) { handlers.cancel = fn; },
  onShow() { }, onWindowResize() { }, showShareMenu() { }, onShareAppMessage() { },
};
if (platform === 'wechat') { api.createWebAudioContext = () => { calls.audio++; return any; }; global.wx = api; }
else { api.getAudioContext = () => { calls.audio++; return any; }; global.tt = api; }

function runFrames(n) { for (let i = 0; i < n; i++) { const f = frames; frames = []; f.forEach(fn => fn()); } }
function tap(x, y) {
  const e = { changedTouches: [{ identifier: 0, clientX: x, clientY: y }] };
  handlers.start(e); handlers.end(e);
}
const assert = (ok, msg) => { if (!ok) { console.error('FAIL ' + platform + ': ' + msg); process.exit(1); } };

require(path.join('..', dir, 'game.js'));
assert(calls.canvas >= 1, '没有创建画布');
assert(handlers.start && handlers.move && handlers.end && handlers.cancel, '触摸事件没接上');
runFrames(3);
assert(frames.length === 1, '渲染循环没有继续');

// 沿屏幕竖直中线往下点，直到落下第一颗子（落子时会振动一下）
let placedY = 0;
for (let y = 120; y < 820 && !placedY; y += 20) { tap(195, y); if (calls.vibrate) placedY = y; }
assert(placedY, '点棋盘没有落子');
assert(calls.audio === 1, '音频上下文没有通过平台接口创建');
runFrames(3);

// 静音键在左上角（没有返回键时是第一个图标）：点一下应该写入存档
for (let y = 60; y < 400 && !calls.set.includes('muted'); y += 6) tap(32, y);
assert(storage.muted === '1', '静音设置没有存下来');

// 等白狗 AI 走一步，再画几帧
setTimeout(() => {
  runFrames(5);
  console.log('OK ' + platform + '：落子 y=' + placedY + '，画布 ' + calls.canvas + ' 块，存档键 ' + JSON.stringify(Object.keys(storage)));
  process.exit(0);
}, 700);
