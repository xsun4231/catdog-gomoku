/*
 * 猫狗五子棋 · 小红书小工具入口（平台适配）
 * 游戏本体在 game-core.js，这里只负责：
 *   - 本地缓存：容器 Storage JS API（9.46+），不可用时只存在内存里（不回退浏览器存储）
 *   - 顶部避让：getWindowInfo（9.49+）的安全区和宿主按钮；拿不到时用 CSS 安全区变量
 *   - 触感：vibrateShort（9.50+），只在自己落子和分出胜负时触发
 *   - 存没下完的棋；切到后台时暂停
 *   - 触摸 / 鼠标事件转给游戏核心
 * 直接交付 ES2017，经典脚本，无内联脚本。
 */
(function () {
  'use strict';

  var STORAGE_MIN = 9460, WINDOW_INFO_MIN = 9490, VIBRATE_MIN = 9500;
  var STORE_KEYS = ['ai-progress', 'muted', 'zoom-tip', 'moves', 'undo-left', 'streak', 'streak-top'];
  var miniTool = window.xhs && window.xhs.miniTool;
  var canvas = document.getElementById('game');
  var intro = document.getElementById('intro');
  var statusEl = document.getElementById('startup-status');

  // 旧客户端可能静默忽略未知调用、Promise 一直不返回，所有端能力都加超时
  function withTimeout(promise, ms) {
    return new Promise(function (resolve, reject) {
      var timer = setTimeout(function () { reject(new Error('timeout')); }, ms);
      promise.then(function (v) { clearTimeout(timer); resolve(v); }, function (e) { clearTimeout(timer); reject(e); });
    });
  }
  function hasApi(name) { return !!miniTool && typeof miniTool[name] === 'function'; }

  // ---- 客户端版本（buildVersion 末三位是编译序号） ----
  function readBuildVersion(launchOptions) {
    var env = launchOptions && launchOptions.miniToolEnv;
    return Number(env && env.buildVersion) || 0;
  }
  async function getBuildVersion() {
    var v = readBuildVersion(window.xhs && window.xhs.launchOptions);
    if (v) return v;
    if (!hasApi('getLaunchOptions')) return 0;
    try { return readBuildVersion(await withTimeout(miniTool.getLaunchOptions(), 1500)); } catch (e) { return 0; }
  }
  var clientVersion = 0;
  var atLeast = function (min) { return clientVersion >= min; };

  // ---- 本地缓存 ----
  var mem = {}, canStore = false;
  async function loadStorage() {
    canStore = atLeast(STORAGE_MIN) && hasApi('getStorage') && hasApi('setStorage');
    if (!canStore) return;
    for (var i = 0; i < STORE_KEYS.length; i++) {
      var key = STORE_KEYS[i];
      try {
        var res = await withTimeout(miniTool.getStorage({ key: key }), 1500);
        if (res && typeof res.data === 'string') mem[key] = JSON.parse(res.data);
      } catch (e) { /* 读不到就用默认值 */ }
    }
  }
  var store = {
    get: function (k) { return mem[k] == null ? null : String(mem[k]); },
    set: function (k, v) {
      mem[k] = v;
      if (!canStore) return;
      withTimeout(miniTool.setStorage({ key: k, data: JSON.stringify(String(v)) }), 3000).catch(function () { });
    },
  };

  // ---- 没下完的棋和还剩几次悔棋：退出再进来接着下 ----
  function savedMoves() {
    try {
      var list = JSON.parse(store.get('moves'));
      var ok = Array.isArray(list) && list.every(function (m) {
        return Array.isArray(m) && m.length === 2 && m.every(function (v) { return Number.isInteger(v) && v >= 0 && v < 15; });
      });
      return ok && list.length ? list : null;
    } catch (e) { return null; }
  }
  function savedUndoLeft() {
    var n = parseInt(store.get('undo-left'), 10);
    return n >= 0 ? n : undefined;
  }
  function saveMoves(moves, winner, state) {
    if (store.get('undo-left') !== String(state.undoLeft)) store.set('undo-left', state.undoLeft);
    store.set('moves', JSON.stringify(winner ? [] : moves.map(function (m) { return [m[0], m[1]]; })));
  }

  // ---- 顶部安全区 ----
  function cssSafeTop() {
    var probe = document.createElement('div');
    probe.style.cssText = 'position:absolute;visibility:hidden;padding-top:var(--safe-area-inset-top, env(safe-area-inset-top, 0px))';
    document.body.appendChild(probe);
    var v = parseFloat(getComputedStyle(probe).paddingTop) || 0;
    document.body.removeChild(probe);
    return v;
  }
  var topInset = 0;
  async function readWindowInfo() {
    if (!atLeast(WINDOW_INFO_MIN) || !hasApi('getWindowInfo')) return false;
    try {
      var info = await withTimeout(miniTool.getWindowInfo(), 1500);
      var top = (info.safeArea && info.safeArea.top) || info.statusBarHeight || 0;
      var btns = info.menuButtons || {};
      ['back', 'me', 'share'].forEach(function (n) { if (btns[n]) top = Math.max(top, btns[n].bottom); });
      topInset = top + 6; // 标题和右上角重开键放到宿主按钮下面
      return true;
    } catch (e) { return false; }
  }

  // ---- 触感 ----
  function haptic(kind) {
    if (!atLeast(VIBRATE_MIN) || !hasApi('vibrateShort')) return;
    withTimeout(miniTool.vibrateShort({ type: kind === 'win' ? 'medium' : 'light' }), 1500).catch(function () { });
  }

  // ---- 启动 ----
  var game = null;
  function startGame() {
    var ctx = canvas.getContext('2d');
    var moves = savedMoves();
    game = window.createCatDogGomoku({
      canvas: canvas,
      ctx: ctx,
      now: function () { return performance.now(); },
      size: function () { return { w: window.innerWidth, h: window.innerHeight, dpr: window.devicePixelRatio || 1 }; },
      safeTop: function () { return topInset; },
      store: store,
      makeCanvas: function () { return document.createElement('canvas'); },
      loadImage: function (src, done) { var im = new Image(); im.onload = done; im.src = src; return im; },
      raf: function (fn) { window.requestAnimationFrame(fn); },
      // 小工具没有“退出”接口，关闭由容器自己的按钮负责，所以不画返回键
      onResize: function (W, H) { canvas.style.width = W + 'px'; canvas.style.height = H + 'px'; },
      haptic: haptic,
      moves: moves,
      undoLeft: moves ? savedUndoLeft() : undefined,
      onChange: saveMoves,
      PetArt: window.PetArt,
      Sfx: window.Sfx,
    });
    canvas.addEventListener('pointerdown', function (e) { if (e.button > 0) return; game.onPress(e.clientX, e.clientY, e.pointerId); });
    canvas.addEventListener('pointerup', function (e) { game.onRelease(e.clientX, e.clientY, e.pointerType !== 'mouse', e.pointerId); });
    canvas.addEventListener('pointermove', function (e) { game.onMove(e.clientX, e.clientY, e.pointerId); if (e.pointerType === 'mouse') game.onHover(e.clientX, e.clientY); });
    ['pointercancel', 'pointerleave'].forEach(function (n) { canvas.addEventListener(n, function (e) { game.onCancel(e.pointerId); }); });
    canvas.addEventListener('wheel', function (e) { e.preventDefault(); game.onWheel(e.clientX, e.clientY, e.deltaY); }, { passive: false });
    window.addEventListener('resize', function () { game.layout(); });
    // 切到后台就停下，白狗也不落子；回来接着下
    var asleep = false;
    document.addEventListener('visibilitychange', function () {
      if (document.hidden === asleep) return;
      asleep = document.hidden;
      if (asleep) game.suspend(); else game.resume();
    });
    // 第一帧画出来再撤掉静态首屏，避免闪白
    window.requestAnimationFrame(function () { window.requestAnimationFrame(function () { intro.className = 'hidden'; }); });
  }

  async function boot() {
    try {
      if (!window.createCatDogGomoku || !window.PetArt || !window.Sfx || !canvas.getContext) throw new Error('missing module');
      topInset = cssSafeTop();
      clientVersion = Math.floor((await getBuildVersion()) / 1000);
      await loadStorage();
      var gotInfo = await readWindowInfo();
      startGame();
      if (!gotInfo) topInset = Math.max(topInset, cssSafeTop());
    } catch (e) {
      statusEl.textContent = '棋盘加载失败，请退出小工具后重新打开。';
    }
  }
  boot();
}());
