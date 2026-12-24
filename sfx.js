// 猫狗五子棋 · 音效（全部用 Web Audio 实时合成，不需要音频文件）
// 网页用 AudioContext，微信小游戏用 wx.createWebAudioContext；其他平台用 Sfx.useContext(fn) 传入。
// 用法：Sfx.unlock()（在第一次触摸里调用）→ Sfx.place(kind, tier) / Sfx.tierUp(tier) / Sfx.win(kind, delay)；Sfx.setMuted(true/false) 静音
(function (root) {
  const CAT = 1, DOG = 2;
  // 全部是“啵”“叮”一类的可爱音效，没有猫狗叫声
  const isWx = typeof wx !== 'undefined' && typeof wx.createCanvas === 'function';
  let ctx = null, master = null, noiseBuf = null;
  let factory = null; // 平台自己提供音频上下文（抖音小游戏等），见 useContext

  // 苹果手机来电、锁屏后状态是 interrupted，也要恢复
  function wake() {
    if (ctx.state === 'running' || ctx.state === 'closed' || !ctx.resume) return;
    const r = ctx.resume(); if (r && r.catch) r.catch(() => { });
  }
  function ensure() {
    if (ctx) { wake(); return ctx; }
    try {
      if (factory) ctx = factory();
      else if (isWx) ctx = wx.createWebAudioContext ? wx.createWebAudioContext() : null;
      else { const AC = root.AudioContext || root.webkitAudioContext; ctx = AC ? new AC() : null; }
    } catch (e) { ctx = null; }
    if (!ctx) return null;
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.6;
    const comp = ctx.createDynamicsCompressor ? ctx.createDynamicsCompressor() : null;
    if (comp) { master.connect(comp); comp.connect(ctx.destination); } else master.connect(ctx.destination);
    const n = Math.floor(ctx.sampleRate * 1.5);
    noiseBuf = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    wake();
    return ctx;
  }

  // ---- 小工具 ----
  function gainNode(pts, t0, out) { // pts: [[秒, 音量], ...] 线性包络
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t0);
    for (const [dt, v] of pts) g.gain.linearRampToValueAtTime(v, t0 + dt);
    g.connect(out || master); return g;
  }
  function filt(type, f, q) { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q) b.Q.value = q; return b; }
  function ramp(param, t0, pts) { param.setValueAtTime(pts[0][1], t0); for (let i = 1; i < pts.length; i++) param.linearRampToValueAtTime(pts[i][1], t0 + pts[i][0]); }
  function osc(type, t0, dur) { const o = ctx.createOscillator(); o.type = type; o.start(t0); o.stop(t0 + dur + 0.05); return o; }
  function noise(t0, dur) { const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.start(t0); s.stop(t0 + dur + 0.05); return s; }
  const jitter = () => 0.96 + Math.random() * 0.08;

  // ---- 落子声：圆圆的 “啵噜”（正弦气泡音往上一挑）+ 一点木头 “嗒” + 高八度的亮音 ----
  function bloop(t0, f, vol) {
    const o = osc('sine', t0, 0.18);
    o.frequency.setValueAtTime(f * 0.72, t0);
    o.frequency.exponentialRampToValueAtTime(f * 1.55, t0 + 0.07);
    o.frequency.exponentialRampToValueAtTime(f * 1.4, t0 + 0.16);
    o.connect(gainNode([[0.004, vol], [0.05, vol * 0.7], [0.17, 0.0001]], t0));
    const h = osc('triangle', t0, 0.12); // 亮一点的泛音
    h.frequency.setValueAtTime(f * 1.45, t0);
    h.frequency.exponentialRampToValueAtTime(f * 3.1, t0 + 0.06);
    h.connect(gainNode([[0.003, vol * 0.22], [0.1, 0.0001]], t0));
    const n = noise(t0, 0.03), bp = filt('bandpass', 2400, 1.4); // 落在棋盘上的轻轻一 “嗒”
    n.connect(bp); bp.connect(gainNode([[0.002, vol * 0.45], [0.028, 0.0001]], t0));
  }

  // ---- 开场：三个往上走的 “啵” + 一声 “叮”，像打招呼 ----
  let greetPending = false;
  function playGreet(delay) {
    const t = ctx.currentTime + delay;
    bloop(t, 620, 0.17);
    bloop(t + 0.13, 780, 0.17);
    bloop(t + 0.26, 930, 0.18);
    chime(t + 0.42, [1568, 2093], 0.08, 0.1);
  }

  // ---- 叮：小三角波琶音 ----
  function chime(t0, notes, step, vol) {
    notes.forEach((f, i) => {
      const t = t0 + i * step, o = osc('triangle', t, 0.5); o.frequency.value = f;
      o.connect(gainNode([[0.008, vol], [0.45, 0.0001]], t));
    });
  }


  let muted = false;
  const api = {
    // 静音：不再发声，并把正在响的声音（比如胜利音效）立刻掐掉
    setMuted(m) {
      muted = !!m;
      if (muted) greetPending = false;
      if (master && ctx) { try { master.gain.setValueAtTime(muted ? 0 : 0.6, ctx.currentTime); } catch (e) { master.gain.value = muted ? 0 : 0.6; } }
    },
    isMuted() { return muted; },
    // 小游戏平台适配：传入一个返回 WebAudio 上下文的函数（要在第一次发声前调用）
    useContext(fn) { factory = fn; },
    unlock() {
      if (!ensure()) return;
      if (greetPending) { greetPending = false; const go = () => playGreet(0.05); ctx.resume ? Promise.resolve(ctx.resume()).then(go, go) : go(); }
    },
    // 开场 “汪汪，喵~”：能自动播放就马上播；被浏览器拦住（还没交互过）就留到第一次触摸时播
    greet() {
      if (muted) return;
      if (!ensure()) { greetPending = true; return; }
      if (ctx.state === 'running') playGreet(0.15);
      else {
        greetPending = true;
        // 有的环境（刷新过、小游戏）resume 会直接成功
        if (ctx.resume) Promise.resolve(ctx.resume()).then(() => { if (greetPending && ctx.state === 'running') { greetPending = false; playGreet(0.05); } }, () => { });
      }
    },
    // 落子：猫是高一点、脆一点的 “啵”；狗是低一点、会再弹一下的 “啵嘟”。连子越长音越高
    place(kind, tier) {
      if (muted || !ensure()) return;
      const t = ctx.currentTime + 0.01, k = (1 + 0.045 * (Math.max(1, Math.min(5, tier)) - 1)) * jitter();
      if (kind === CAT) bloop(t, 680 * k, 0.16);
      else { bloop(t, 500 * k, 0.17); bloop(t + 0.085, 620 * k, 0.07); }
    },
    // 试听落子声（调音用）
    preview(kind, tier, delay) {
      if (!ensure()) return; const t = ctx.currentTime + (delay || 0), k = 1 + 0.045 * (tier - 1);
      if (kind === CAT) bloop(t, 680 * k, 0.16); else { bloop(t, 500 * k, 0.17); bloop(t + 0.085, 620 * k, 0.07); }
    },
    // 连子升级到 3/4/5：叮一声，级别越高越亮
    tierUp(tier) {
      if (muted || !ensure()) return; const t = ctx.currentTime + 0.12;
      if (tier >= 5) chime(t, [1319, 1760], 0.07, 0.12);
      else if (tier >= 4) chime(t, [1175, 1568], 0.07, 0.1);
      else chime(t, [1047], 0.07, 0.08);
    },
    // 胜利：一串往上跳的 “啵啵啵” + 叮叮琶音 + 高处闪一下；狗赢整体低一点。平局只有琶音
    win(kind, delay) {
      if (muted || !ensure()) return; const t = ctx.currentTime + (delay || 0);
      if (kind === CAT || kind === DOG) {
        const k = kind === DOG ? 0.84 : 1;
        [0, 0.1, 0.2, 0.3].forEach((dt, i) => bloop(t + dt, [620, 740, 880, 1040][i] * k, 0.3));
        chime(t + 0.42, [1047, 1319, 1568, 2093], 0.08, 0.22);
        chime(t + 0.82, [2637, 3136], 0.06, 0.1);
      } else chime(t, [1047, 1319, 1568, 2093], 0.09, 0.12);
    },
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Sfx = api;
})(typeof window !== 'undefined' ? window : (typeof GameGlobal !== 'undefined' ? GameGlobal : (typeof globalThis !== 'undefined' ? globalThis : {})));
