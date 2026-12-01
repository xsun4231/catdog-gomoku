/*
 * 猫狗五子棋 · 游戏核心（网页 / 小红书小程序 / 微信小游戏共用）
 * 全部 UI 画在一块 canvas 上。平台相关的东西都从参数 P 传进来：
 *   P.canvas, P.ctx            主画布和 2d 上下文
 *   P.now()                    毫秒时间
 *   P.size() -> {w, h, dpr}    逻辑尺寸
 *   P.safeTop()                顶部安全区（小程序胶囊下方）
 *   P.store.get/set            本地存储
 *   P.makeCanvas(w, h, key)    离屏画布（棋盘贴图）
 *   P.raf(fn)                  下一帧
 *   P.exit                     退出函数；没有就不显示返回键
 *   P.onResize(W, H)           可选：布局后回调
 *   P.haptic(kind)             可选：'place' / 'win' 时的触感反馈
 *   P.PetArt, P.Sfx            美术和音效模块
 * 返回 { onPress, onMove, onRelease, onCancel, onHover, onWheel, layout }，由平台把触摸 / 鼠标事件转进来。
 * 触摸要带上手指 id（双指缩放用）：onPress(x, y, id) / onMove(x, y, id) / onRelease(x, y, isTouch, id) / onCancel(id)
 */
(function (root) {
'use strict';
function createGame_(P) {
/*
 * 猫狗五子棋 · 原型
 * 全部 UI 都画在一块 canvas 上（不依赖 DOM），方便直接移植到微信小游戏。
 * 结构：平台适配 → 规则 → AI → 棋子绘制 → 界面/动画 → 输入
 */

// ================= 平台适配（由调用方传入 P） =================
const cv = P.canvas;
const c = P.ctx;
const now = P.now;
const sysSize = P.size;
const safeTop = P.safeTop || (() => 0);
const PetArt = P.PetArt, Sfx = P.Sfx;

// ================= 规则 =================
const N = 15;
const EMPTY = 0, CAT = 1, DOG = 2;           // 黑猫先手，白狗后手
const DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]];
const NAME = { [CAT]: '黑猫', [DOG]: '白狗' };

function createGame() {
  return { board: Array.from({ length: N }, () => new Array(N).fill(EMPTY)), turn: CAT, moves: [], winner: 0, winLine: null };
}
const inB = (x, y) => x >= 0 && y >= 0 && x < N && y < N;
function runThrough(b, x, y, dx, dy) {
  const p = b[y][x], cells = [[x, y]];
  let i = x + dx, j = y + dy;
  while (inB(i, j) && b[j][i] === p) { cells.push([i, j]); i += dx; j += dy; }
  i = x - dx; j = y - dy;
  while (inB(i, j) && b[j][i] === p) { cells.unshift([i, j]); i -= dx; j -= dy; }
  return cells;
}
// 棋子形态 = 它所在的最长同色连线长度（1~5）
function tierAt(b, x, y) {
  let m = 1;
  for (const [dx, dy] of DIRS) m = Math.max(m, runThrough(b, x, y, dx, dy).length);
  return Math.min(5, m);
}
function computeTiers(b) {
  const t = Array.from({ length: N }, () => new Array(N).fill(0));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (b[y][x]) t[y][x] = tierAt(b, x, y);
  return t;
}
function place(g, x, y) {
  if (g.winner || !inB(x, y) || g.board[y][x]) return false;
  g.board[y][x] = g.turn;
  g.moves.push([x, y, g.turn]);
  for (const [dx, dy] of DIRS) {
    const r = runThrough(g.board, x, y, dx, dy);
    if (r.length >= 5) { g.winner = g.turn; g.winLine = r; break; }
  }
  if (!g.winner && g.moves.length === N * N) g.winner = -1; // 平局
  if (!g.winner) g.turn = 3 - g.turn;
  return true;
}
function undoMove(g) {
  const m = g.moves.pop(); if (!m) return;
  g.board[m[1]][m[0]] = EMPTY; g.turn = m[2]; g.winner = 0; g.winLine = null;
}

// ================= AI（简单评分，够休闲玩家用） =================
function lineScore(cnt, open) {
  if (cnt >= 5) return 1e6;
  if (open === 0) return 0;
  const T = { 4: [0, 6000, 60000], 3: [0, 400, 5000], 2: [0, 40, 400], 1: [0, 4, 20] };
  return T[cnt][open];
}
function evalPoint(b, x, y, p) {
  let s = 0;
  for (const [dx, dy] of DIRS) {
    let cnt = 1, open = 0, i = x + dx, j = y + dy;
    while (inB(i, j) && b[j][i] === p) { cnt++; i += dx; j += dy; }
    if (inB(i, j) && b[j][i] === EMPTY) open++;
    i = x - dx; j = y - dy;
    while (inB(i, j) && b[j][i] === p) { cnt++; i -= dx; j -= dy; }
    if (inB(i, j) && b[j][i] === EMPTY) open++;
    s += lineScore(cnt, open);
  }
  return s;
}
function hasNeighbor(b, x, y, d) {
  for (let j = y - d; j <= y + d; j++) for (let i = x - d; i <= x + d; i++) if (inB(i, j) && b[j][i]) return true;
  return false;
}
const store = {
  get(k) { try { return P.store.get(k); } catch (e) { return null; } },
  set(k, v) { try { P.store.set(k, v); } catch (e) { } },
};
// ---- 难度：0~10 级，5 级 = 原来的 AI。不在界面上显示 ----
// 0~4：防守权重降低、偶尔“没看见”对手的威胁；6~10：在候选点上做 2~4 步的 alpha-beta 搜索
function aiParams(lv) {
  return {
    defW: lv < 5 ? 0.55 + 0.09 * lv : 1,
    blunder: lv < 5 ? [0.42, 0.34, 0.25, 0.17, 0.08][lv] : 0,
    seeWin: lv <= 1 ? 0.8 : 1,
    depth: [0, 0, 0, 0, 0, 0, 2, 2, 3, 4, 4][lv],
    width: [0, 0, 0, 0, 0, 0, 7, 10, 9, 9, 11][lv],
  };
}
function rankMoves(b, me, defW, noise) {
  const op = 3 - me, mid = (N - 1) / 2, list = [];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (b[y][x] || !hasNeighbor(b, x, y, 2)) continue;
    const att = evalPoint(b, x, y, me);
    const s = att * 1.1 + evalPoint(b, x, y, op) * defW - (Math.abs(x - mid) + Math.abs(y - mid)) * 0.5 + Math.random() * noise;
    list.push({ x, y, s, win: att >= 1e6 });
  }
  return list.sort((p, q) => q.s - p.s);
}
// 整盘评估：数每个 5 格窗口里只有一方棋子的情况，子越多分越高（自然覆盖跳三、跳四）
const WIN_W = [0, 1, 12, 150, 3000, 1e7];
function evalBoard(b, side) {
  let ms = 0, os = 0, myFour = false;
  for (const [dx, dy] of DIRS) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const ex = x + dx * 4, ey = y + dy * 4; if (!inB(ex, ey)) continue;
    let m = 0, o = 0;
    for (let k = 0; k < 5; k++) { const v = b[y + dy * k][x + dx * k]; if (v === side) m++; else if (v) o++; }
    if (m && !o) { ms += WIN_W[m]; if (m === 4) myFour = true; } else if (o && !m) os += WIN_W[o];
  }
  if (myFour) return 5e6; // 轮到自己且有冲四：下一手就赢
  return ms * 1.2 - os;
}
const fives = (b, x, y) => DIRS.some(([dx, dy]) => runThrough(b, x, y, dx, dy).length >= 5);
function negamax(b, me, depth, alpha, beta, width) {
  const moves = rankMoves(b, me, 1, 0).slice(0, width);
  if (!moves.length) return 0;
  let best = -Infinity;
  for (const m of moves) {
    b[m.y][m.x] = me;
    const v = fives(b, m.x, m.y) ? 1e8 + depth : depth <= 1 ? -evalBoard(b, 3 - me) : -negamax(b, 3 - me, depth - 1, -beta, -alpha, width);
    b[m.y][m.x] = EMPTY;
    if (v > best) best = v;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}
function aiMove(g, lv) {
  const b = g.board, me = g.turn, mid = (N - 1) / 2, P = aiParams(lv);
  if (!g.moves.length) return [mid, mid];
  const list = rankMoves(b, me, P.defW, 3);
  if (!list.length) return null;
  const win = list.find(m => m.win);
  if (win && Math.random() < P.seeWin) return [win.x, win.y];
  if (P.depth) {
    let best = -Infinity, bm = list[0];
    for (const m of list.slice(0, P.width)) {
      b[m.y][m.x] = me;
      const v = -negamax(b, 3 - me, P.depth - 1, -Infinity, -best, P.width) + Math.random() * 2;
      b[m.y][m.x] = EMPTY;
      if (v > best) { best = v; bm = m; }
    }
    return [bm.x, bm.y];
  }
  // 低难度：偶尔走成第 2~5 好的点（看漏威胁）
  if (list.length > 1 && Math.random() < P.blunder) { const m = list[1 + Math.floor(Math.random() * Math.min(4, list.length - 1))]; return [m.x, m.y]; }
  return [list[0].x, list[0].y];
}

// ---- 难度进度：赢 1 局 +1，每 2 点升 1 级（10 胜到 5 级、20 胜到 10 级）；输一局降 4 级 ----
let aiProgress = Math.max(0, Math.min(20, parseInt(store.get('ai-progress'), 10) || 0));
// 静音设置（左上角喇叭键），记在本地
let muted = store.get('muted') === '1';
if (Sfx.setMuted) Sfx.setMuted(muted);
function toggleMute() {
  muted = !muted; store.set('muted', muted ? '1' : '0');
  if (Sfx.setMuted) Sfx.setMuted(muted);
  if (!muted) Sfx.tierUp(3); // 打开声音时“叮”一下
}
const aiLevel = () => Math.min(10, Math.floor(aiProgress / 2));
function recordResult(winner) {
  if (winner === CAT) aiProgress = Math.min(20, aiProgress + 1);
  else if (winner === DOG) aiProgress = Math.max(0, aiProgress - 8);
  else return; // 平局不变
  store.set('ai-progress', String(aiProgress));
}

// ================= 绘制工具 =================
function oval(x, y, rx, ry, rot) {
  c.save(); c.translate(x, y); if (rot) c.rotate(rot); c.scale(rx, ry);
  c.beginPath(); c.arc(0, 0, 1, 0, Math.PI * 2); c.restore();
}
function rr(x, y, w, h, r) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
function star4(x, y, s) {
  c.beginPath(); c.moveTo(x, y - s); c.quadraticCurveTo(x, y, x + s, y); c.quadraticCurveTo(x, y, x, y + s);
  c.quadraticCurveTo(x, y, x - s, y); c.quadraticCurveTo(x, y, x, y - s); c.fill();
}
function heart(x, y, s) {
  c.beginPath(); c.moveTo(x, y + 0.6 * s);
  c.bezierCurveTo(x + 1.1 * s, y - 0.1 * s, x + 0.5 * s, y - 0.9 * s, x, y - 0.35 * s);
  c.bezierCurveTo(x - 0.5 * s, y - 0.9 * s, x - 1.1 * s, y - 0.1 * s, x, y + 0.6 * s); c.fill();
}
function paw(x, y, s) {
  oval(x, y + s * 0.25, s * 0.5, s * 0.4); c.fill();
  [[-0.5, -0.3], [-0.18, -0.62], [0.18, -0.62], [0.5, -0.3]].forEach(([a, b]) => { oval(x + a * s, y + b * s, s * 0.17, s * 0.21); c.fill(); });
}

// ================= 棋子（美术在 pets.js） =================
// 品种由连子数决定（1~5 子各是一个品种），固定用第一套阵容
const LINEUP = 0;
function drawPet(x, y, R, kind, tier, o) { PetArt.drawTier(c, x, y, R, kind, LINEUP, tier, o); }
const tierBreed = (kind, tier) => PetArt.breedOf(kind, PetArt.breedForTier(kind, LINEUP, tier));


// ================= 棋盘（草地） =================
function makeCanvas(w, h, key) { const k = P.makeCanvas(w, h, key); k.width = w; k.height = h; return k; }
function rng(seed) { return function () { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const THEME = { line: 'rgba(58,100,36,0.4)', star: 'rgba(52,90,30,0.72)', edge: '#8dbd5d', edgeTop: '#a9d67a', soil: '#b98d5e', soilDark: '#9c7347', shadow: 'rgba(90,70,40,0.3)' };
let tex = null;
// 贴图多画一些像素，镜头拉近时也清楚（最大 2048）
function getTex() {
  if (tex) return tex;
  const S = L.board.size + 16, px = Math.min(2048, Math.ceil(S * DPR * N / SPAN_START)), k = makeCanvas(px, px, 0), g = k.getContext('2d');
  g.scale(px / S, px / S); paintGrass(g, S, rng(1234));
  return (tex = k);
}
// 柔光斑：渐隐到同色透明（而不是透明黑），避免发灰
function blob(g, x, y, r, col) { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, col); gr.addColorStop(1, col.replace(/[\d.]+\)$/, '0)')); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }

function paintGrass(g, S, r) {
  const gr = g.createLinearGradient(0, 0, S, S); gr.addColorStop(0, '#c2e396'); gr.addColorStop(1, '#a3cf76');
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  // 深浅不一的光斑，像树荫和阳光
  for (let i = 0; i < 26; i++) blob(g, r() * S, r() * S, 28 + r() * 56, r() < 0.55 ? 'rgba(226,244,176,0.3)' : 'rgba(104,158,66,0.17)');
  // 草叶：短的细的铺满，再加一些三根一簇的草丛
  const cols = ['rgba(118,168,78,0.55)', 'rgba(150,200,104,0.55)', 'rgba(96,148,62,0.45)', 'rgba(205,232,160,0.5)'];
  g.lineWidth = 1; g.lineCap = 'round';
  for (let i = 0, n = S * S / 34; i < n; i++) {
    const x = r() * S, y = r() * S, l = 3 + r() * 4, a = -Math.PI / 2 + (r() - 0.5) * 0.9;
    g.strokeStyle = cols[(r() * cols.length) | 0];
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  g.lineWidth = 1.3;
  for (let i = 0, n = S * S / 2600; i < n; i++) {
    const x = r() * S, y = r() * S, dark = r() < 0.6;
    g.strokeStyle = dark ? 'rgba(84,138,54,0.6)' : 'rgba(214,238,166,0.7)';
    g.beginPath();
    for (const d of [-0.55, 0, 0.55]) { g.moveTo(x, y); g.quadraticCurveTo(x + d * 3, y - 4, x + d * 7, y - 6 - (d ? 0 : 2.5)); }
    g.stroke();
  }
  // 三叶草
  for (let i = 0, n = S * S / 9000; i < n; i++) {
    const x = r() * S, y = r() * S, q = 2 + r() * 0.8, a0 = r() * 6;
    g.fillStyle = 'rgba(92,150,62,0.75)';
    for (let k = 0; k < 3; k++) { const a = a0 + k / 3 * Math.PI * 2; g.beginPath(); g.arc(x + Math.cos(a) * q * 0.85, y + Math.sin(a) * q * 0.85, q, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = 'rgba(190,226,150,0.8)'; g.beginPath(); g.arc(x, y, q * 0.35, 0, Math.PI * 2); g.fill();
  }
  // 小花：白、粉、淡紫、鹅黄，大小不一
  const petals = ['#ffffff', '#ffffff', '#ffd9e4', '#ffc4d4', '#e6dcff', '#fff3b8'];
  for (let i = 0, n = S * S / 5200; i < n; i++) {
    const x = r() * S, y = r() * S, q = 1.3 + r() * 1.1, a0 = r() * 6, np = r() < 0.3 ? 6 : 5;
    g.fillStyle = 'rgba(70,120,45,0.22)'; g.beginPath(); g.arc(x + 0.6, y + 1, q * 2.1, 0, Math.PI * 2); g.fill(); // 花下面一点影子
    g.fillStyle = petals[(r() * petals.length) | 0];
    for (let k = 0; k < np; k++) { const a = a0 + k / np * Math.PI * 2; g.beginPath(); g.arc(x + Math.cos(a) * q * 1.3, y + Math.sin(a) * q * 1.3, q, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = '#ffcf45'; g.beginPath(); g.arc(x, y, q * 0.8, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.6)'; g.beginPath(); g.arc(x - q * 0.25, y - q * 0.25, q * 0.3, 0, Math.PI * 2); g.fill();
  }
  // 零星的亮点，像露珠
  g.fillStyle = 'rgba(255,255,255,0.55)';
  for (let i = 0, n = S * S / 4200; i < n; i++) { g.beginPath(); g.arc(r() * S, r() * S, 0.5 + r() * 0.6, 0, Math.PI * 2); g.fill(); }
}
// ================= 状态 =================
let G = createGame(), tiers = computeTiers(G.board);
const mode = 'ai';              // 人机对战，你执黑猫
let placedAt = {}, popAt = {}, nudgeAt = {}, lastMove = null, ghost = null;
let aiTimer = null, aiThinking = false, winAt = 0, overlayHidden = false;
let particles = [];
let W, H, DPR, L;
const FONT = '"PingFang SC","Microsoft YaHei","Hiragino Sans GB",sans-serif';

function layout() {
  const s = sysSize(); W = s.w; H = s.h; DPR = Math.min(s.dpr, 3);
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  if (P.onResize) P.onResize(W, H);
  // 平板/大屏：棋盘尽量撑满，只受屏幕高度和 1000px 上限约束；标题和图标跟着放大
  const pad = 14, top0 = safeTop(), below = 24;
  const ui0 = Math.max(1, Math.min(1.5, Math.min(W, H) / 560)), headerH = Math.round(64 * ui0);
  const maxBoard = Math.min(Math.min(W, 1000) - pad * 2 - 16, H - top0 - headerH - below - 24);
  const cell = Math.max(14, Math.floor(maxBoard / N)), size = cell * N;
  const ui = Math.max(1, Math.min(1.5, size / 420));
  const colW = Math.min(W, size + pad * 2 + 16), x0 = (W - colW) / 2;
  const total = headerH + size + below;
  let y = top0 + Math.max(0, (H - top0 - total) / 2);
  L = { x0, colW, pad, ui, headerY: y, headerH };
  y += headerH;
  L.board = { x: (W - size) / 2, y: y + 8, size, cell };
  const iy = L.headerY + headerH * 0.44, ir = Math.round(18 * ui);
  tex = null;
  const muteX = P.exit ? x0 + pad + ir * 2 + Math.round(10 * ui) : x0 + pad;
  if (!cam) cam = camTarget();
  L.icons = { back: { x: x0 + pad, y: iy - ir, w: ir * 2, h: ir * 2 }, mute: { x: muteX, y: iy - ir, w: ir * 2, h: ir * 2 }, restart: { x: x0 + colW - pad - ir * 2, y: iy - ir, w: ir * 2, h: ir * 2 } };
}
// ================= 镜头 =================
// cam = 当前看到的正方形范围，单位是格：左上角 (l, t)，边长 s 格。棋盘外框大小不变，只改变里面显示多少格。
const SPAN_START = 9, SPAN_MIN = 5, VIEW_MARGIN = 2, HOLD_MS = 3000;
let cam = null, camV = { l: 0, t: 0, s: 0 }, holdUntil = 0, camMoving = false;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// 自动范围：从中央 9×9 开始，每颗子四周至少留 2 格，只会越来越大，最后是整个棋盘
function camTarget() {
  const a = (N - SPAN_START) / 2, b = a + SPAN_START;
  let x0 = a, y0 = a, x1 = b, y1 = b;
  for (const [x, y] of G.moves) {
    x0 = Math.min(x0, x - VIEW_MARGIN); x1 = Math.max(x1, x + 1 + VIEW_MARGIN);
    y0 = Math.min(y0, y - VIEW_MARGIN); y1 = Math.max(y1, y + 1 + VIEW_MARGIN);
  }
  x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(N, x1); y1 = Math.min(N, y1);
  const s = Math.max(x1 - x0, y1 - y0);
  return { s, l: clamp((x0 + x1 - s) / 2, 0, N - s), t: clamp((y0 + y1 - s) / 2, 0, N - s) };
}
function clampCam() {
  cam.s = clamp(cam.s, SPAN_MIN, N);
  cam.l = clamp(cam.l, 0, N - cam.s); cam.t = clamp(cam.t, 0, N - cam.s);
}
// 手指按着、或放开还不到 3 秒：保持用户的视角；否则用临界阻尼弹簧平滑回到自动范围（起步和停下都柔和）
function stepCam(t, dt) {
  if (pinched && touching() || t < holdUntil) { camV.l = camV.t = camV.s = 0; camMoving = touchCount() > 1; return; }
  const g = camTarget(), w = 6;
  let far = 0;
  for (const k of ['l', 't', 's']) {
    const d = cam[k] - g[k], j = camV[k] + w * d, e = Math.exp(-w * dt);
    cam[k] = g[k] + (d + j * dt) * e; camV[k] = (camV[k] - w * j * dt) * e;
    far = Math.max(far, Math.abs(cam[k] - g[k]), Math.abs(camV[k]));
  }
  camMoving = far > 0.004;
  if (camMoving) ghost = null; // 镜头在动时，悬停预览会和指针错位
  if (!camMoving) { Object.assign(cam, g); camV.l = camV.t = camV.s = 0; }
  clampCam();
}
// 以屏幕上一点为中心缩放 k 倍，再把这一点移到 (mx, my)
function zoomCam(px, py, mx, my, k) {
  const B = L.board, wx = cam.l + (px - B.x) / cellPx(), wy = cam.t + (py - B.y) / cellPx();
  cam.s = clamp(cam.s / k, SPAN_MIN, N);
  cam.l = wx - (mx - B.x) / cellPx(); cam.t = wy - (my - B.y) / cellPx();
  clampCam();
}
const inView = (i, j) => i + 0.5 > cam.l && i + 0.5 < cam.l + cam.s && j + 0.5 > cam.t && j + 0.5 < cam.t + cam.s;
const cellPx = () => L.board.size / cam.s;
const cx = i => L.board.x + (i + 0.5 - cam.l) * cellPx();
const cy = j => L.board.y + (j + 0.5 - cam.t) * cellPx();
const canHumanMove = () => !G.winner && !aiThinking && !(mode === 'ai' && G.turn === DOG);

// ================= 动作 =================
function doPlace(x, y) {
  const before = tiers;
  if (!place(G, x, y)) return false;
  const t = now(), k = y * N + x;
  placedAt[k] = t; lastMove = [x, y]; ghost = null;
  tiers = computeTiers(G.board);
  let upTier = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    if (before[j][i] && tiers[j][i] > before[j][i]) {
      popAt[j * N + i] = t + DROP_MS + 20;
      if (tiers[j][i] >= 3) burst(i, j, tiers[j][i] >= 4 ? 8 : 5);
      upTier = Math.max(upTier, tiers[j][i]);
    }
  }
  // 落地时把周围一圈的棋子也震得晃一下
  for (let j = y - 1; j <= y + 1; j++) for (let i = x - 1; i <= x + 1; i++) if (inB(i, j) && G.board[j][i] && (i !== x || j !== y)) nudgeAt[j * N + i] = t + DROP_MS + 30 * Math.hypot(i - x, j - y);
  landFx(x, y);
  Sfx.place(G.board[y][x], tiers[y][x]);
  if (P.haptic && (G.winner || G.board[y][x] === CAT)) P.haptic(G.winner ? 'win' : 'place'); // 只在自己落子和分出胜负时轻振
  if (upTier >= 3 && !G.winner) Sfx.tierUp(upTier);
  if (G.winner || !inView(x, y)) holdUntil = 0; // 分出胜负、或这一手落在视野外：马上恢复视角
  if (G.winner) { winAt = t; overlayHidden = false; if (mode === 'ai') recordResult(G.winner); if (G.winner > 0) confetti(); Sfx.win(G.winner, 0.6); }
  else if (mode === 'ai' && G.turn === DOG) {
    aiThinking = true;
    aiTimer = setTimeout(() => { aiTimer = null; aiThinking = false; const m = aiMove(G, aiLevel()); if (m) doPlace(m[0], m[1]); }, 520);
  }
  return true;
}
function cancelAI() { if (aiTimer) clearTimeout(aiTimer); aiTimer = null; aiThinking = false; }
// 返回 / 退出：小游戏里退出，网页里回到上一页
function goBack() { if (P.exit) P.exit(); }
function restart() { cancelAI(); G = createGame(); tiers = computeTiers(G.board); placedAt = {}; popAt = {}; nudgeAt = {}; lastMove = null; ghost = null; particles = []; holdUntil = 0; }

// ================= 粒子 =================
// 小爱心跟着棋盘走：位置用格坐标（grid: true），速度仍是像素
function burst(x, y, n) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, v = 60 + Math.random() * 40;
    particles.push({ grid: true, x, y, ox: 0, oy: 0, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 0, life: 0, max: 0.55, type: 'heart', color: '#ff9fb2', size: 4 + Math.random() * 2 });
  }
}
// 落子：一圈白色涟漪 + 几颗小星星
function landFx(x, y) {
  particles.push({ grid: true, x, y, ox: 0, oy: 0, vx: 0, vy: 0, g: 0, life: 0, max: 0.42, type: 'ring', color: '#ffffff', size: 1 });
  for (let i = 0; i < 4; i++) {
    const a = Math.PI * (0.25 + i * 0.5) + (Math.random() - 0.5) * 0.5, v = 55 + Math.random() * 25;
    particles.push({ grid: true, x, y, ox: 0, oy: 0, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 0, life: 0, max: 0.45, type: 'star', color: '#fff8cf', size: 3 + Math.random() * 1.5 });
  }
}
function confetti() {
  const cols = ['#ff8fa3', '#ffd54d', '#8fd3ff', '#b9a7ff', '#9ee6a8'];
  for (let i = 0; i < 70; i++) {
    particles.push({ x: L.x0 + Math.random() * L.colW, y: -20 - Math.random() * 200, vx: (Math.random() - 0.5) * 40, vy: 60 + Math.random() * 80,
      g: 30, life: 0, max: 4, type: Math.random() < 0.5 ? 'heart' : 'paw', color: cols[i % cols.length], size: 6 + Math.random() * 6,
      rot: Math.random() * 6, vr: (Math.random() - 0.5) * 3 });
  }
}
function stepParticles(dt) {
  particles = particles.filter(p => (p.life += dt) < p.max);
  for (const p of particles) { p.vy += p.g * dt; if (p.grid) { p.ox += p.vx * dt; p.oy += p.vy * dt; } else { p.x += p.vx * dt; p.y += p.vy * dt; } if (p.vr) p.rot += p.vr * dt; }
}
function drawParticles() {
  for (const p of particles) {
    c.save(); c.globalAlpha = Math.max(0, 1 - p.life / p.max); c.fillStyle = p.color;
    if (p.grid) c.translate(cx(p.x) + p.ox, cy(p.y) + p.oy); else c.translate(p.x, p.y);
    if (p.rot) c.rotate(p.rot);
    if (p.type === 'ring') { const f = p.life / p.max; c.strokeStyle = p.color; c.lineWidth = Math.max(0.5, 3 * (1 - f)); c.beginPath(); c.arc(0, 0, cellPx() * (0.38 + 0.4 * f), 0, Math.PI * 2); c.stroke(); }
    else if (p.type === 'star') star4(0, 0, p.size); else if (p.type === 'heart') heart(0, 0, p.size); else paw(0, 0, p.size);
    c.restore();
  }
}

// ================= 画面 =================
// 果冻回弹：先压扁再弹起，来回几下慢慢停住。返回的 q > 0 表示压扁（变宽变矮）
const DROP_MS = 110;
const jelly = (b, amp) => b <= 0 || b > 900 ? 0 : amp * Math.exp(-b / 150) * Math.cos(b / 52) * Math.min(1, b / 40);
const BG_PAWS = Array.from({ length: 18 }, (_, i) => [((i * 97) % 100) / 100, ((i * 61 + 13) % 100) / 100, (i % 5) * 0.6 - 1.2, 9 + (i * 7) % 9, i % 3]);
const BG_DOTS = Array.from({ length: 9 }, (_, i) => [((i * 53 + 7) % 100) / 100, ((i * 37 + 29) % 100) / 100, 40 + (i * 23) % 70]);

function drawBackground() {
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#fff7ea'); g.addColorStop(0.55, '#ffeeda'); g.addColorStop(1, '#fddcc8');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  // 大大的柔和圆点 + 爪印、爱心、小星星
  c.fillStyle = 'rgba(255,255,255,0.28)';
  for (const [a, b, r] of BG_DOTS) { c.beginPath(); c.arc(a * W, b * H, r, 0, Math.PI * 2); c.fill(); }
  for (const [a, b, r, sz, kind] of BG_PAWS) {
    c.save(); c.translate(a * W, b * H); c.rotate(r);
    if (kind === 0) { c.fillStyle = 'rgba(214,160,120,0.14)'; paw(0, 0, sz); }
    else if (kind === 1) { c.fillStyle = 'rgba(255,150,170,0.16)'; heart(0, 0, sz * 0.8); }
    else { c.fillStyle = 'rgba(255,200,90,0.2)'; star4(0, 0, sz * 0.8); }
    c.restore();
  }
}
function drawHeader(t) {
  const mid = W / 2, y = L.headerY;
  c.textAlign = 'center'; c.textBaseline = 'middle';
  const fs = Math.round(26 * L.ui), ty = y + L.headerH * 0.44;
  c.font = 'bold ' + fs + 'px ' + FONT;
  // 标题：白色描边 + 一点投影，两边各探出一只小猫小狗
  c.lineJoin = 'round'; c.strokeStyle = 'rgba(214,160,120,0.35)'; c.lineWidth = fs * 0.3; c.strokeText('猫狗五子棋', mid, ty + fs * 0.07);
  c.strokeStyle = '#ffffff'; c.lineWidth = fs * 0.24; c.strokeText('猫狗五子棋', mid, ty);
  c.fillStyle = '#6b4a3a'; c.fillText('猫狗五子棋', mid, ty);
  const hw = fs * 2.5, hr = fs * 0.44, hx = hw + hr * 1.7;
  if (mid - hx - hr * 1.3 > L.icons.mute.x + L.icons.mute.w + 2) {
    PetArt.draw(c, mid - hx, ty + hr * 0.1, hr, CAT, PetArt.breedForTier(CAT, LINEUP, 2), 3, { t, headOnly: true });
    PetArt.draw(c, mid + hx, ty + hr * 0.1, hr, DOG, PetArt.breedForTier(DOG, LINEUP, 3), 3, { t: t + 2100, headOnly: true });
  }
  if (P.exit) drawIcon(L.icons.back, 'back', t); // 平台没有“退出”就不画返回键
  drawIcon(L.icons.mute, muted ? 'muted' : 'sound', t);
  drawIcon(L.icons.restart, 'restart', t);
}
function drawIcon(b, kind, t) {
  const k = b.w / 36, x = 0, y = 0, r = 18;
  c.save(); c.translate(b.x + b.w / 2, b.y + b.h / 2); c.scale(k, k); // 图标按 36px 画，再整体缩放
  c.fillStyle = 'rgba(214,160,120,0.35)'; c.beginPath(); c.arc(x, y + 2.5, r, 0, Math.PI * 2); c.fill(); // 按钮底下一圈厚度
  c.fillStyle = '#fffdf8'; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
  c.strokeStyle = '#efd2b4'; c.lineWidth = 1.5; c.stroke();
  c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = 1.5; c.beginPath(); c.arc(x, y, r - 2.5, Math.PI * 1.1, Math.PI * 1.9); c.stroke();
  c.strokeStyle = '#6b4a3a'; c.lineWidth = 2.6; c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath();
  if (kind === 'back') { c.moveTo(x + 3, y - 7); c.lineTo(x - 4, y); c.lineTo(x + 3, y + 7); c.stroke(); }
  else if (kind === 'sound' || kind === 'muted') {
    // 小喇叭：方块 + 喇叭口
    c.fillStyle = '#6b4a3a'; c.lineWidth = 2;
    c.moveTo(x - 9, y - 3.5); c.lineTo(x - 5, y - 3.5); c.lineTo(x + 1, y - 8.5); c.lineTo(x + 1, y + 8.5); c.lineTo(x - 5, y + 3.5); c.lineTo(x - 9, y + 3.5); c.closePath();
    c.fill(); c.stroke();
    c.lineWidth = 2.4; c.beginPath();
    if (kind === 'sound') { // 两道声波
      c.arc(x + 2, y, 5, -0.8, 0.8); c.stroke();
      c.beginPath(); c.arc(x + 2, y, 9.5, -0.85, 0.85); c.stroke();
    } else { // 静音：一个叉
      c.moveTo(x + 5, y - 4.5); c.lineTo(x + 11, y + 4.5); c.moveTo(x + 11, y - 4.5); c.lineTo(x + 5, y + 4.5); c.stroke();
    }
  }
  else {
    const a0 = -Math.PI * 0.35, a1 = Math.PI * 1.45, rr2 = 7.5;
    c.arc(x, y, rr2, a0, a1); c.stroke();
    const ex = x + rr2 * Math.cos(a0), ey = y + rr2 * Math.sin(a0); // 箭头
    c.fillStyle = '#6b4a3a'; c.beginPath(); c.moveTo(ex + 4.5, ey - 4.5); c.lineTo(ex + 3.5, ey + 3.5); c.lineTo(ex - 3.5, ey - 1.5); c.closePath(); c.fill();
  }
  c.restore();
}
function drawBoard(t) {
  const { x, y, size, cell: cell0 } = L.board, cell = cellPx();
  const th = THEME, S = size + 16, bx = x - 8, by = y - 8;
  // 一块厚厚的草皮：底下露出一圈泥土，上面是草地
  const lip = Math.round(7 * L.ui);
  c.save(); c.shadowColor = th.shadow; c.shadowBlur = 18; c.shadowOffsetY = 6;
  c.fillStyle = th.soilDark; rr(bx, by + lip, S, S, 18); c.fill(); c.restore();
  c.fillStyle = th.soil; rr(bx, by + lip - 2, S, S, 18); c.fill();
  const eg = c.createLinearGradient(0, by, 0, by + S); eg.addColorStop(0, th.edgeTop); eg.addColorStop(1, th.edge);
  c.fillStyle = eg; rr(bx, by, S, S, 18); c.fill();
  // 里面的内容跟着镜头缩放移动，外框固定
  c.save(); rr(bx, by, S, S, 18); c.clip();
  const z = cell / cell0;
  // 贴图四周比棋盘多 8px；铺满外框（镜头贴边时也不露底）
  c.drawImage(getTex(), x - cam.l * cell - 8 * z, y - cam.t * cell - 8 * z, S * z, S * z);
  c.strokeStyle = th.line; c.lineWidth = Math.min(1.6, z);
  c.beginPath();
  for (let i = 0; i < N; i++) {
    // 停着时对齐像素更锐利，移动时不取整避免抖动
    const p = camMoving ? cx(i) : Math.round(cx(i)) + 0.5, q = camMoving ? cy(i) : Math.round(cy(i)) + 0.5;
    c.moveTo(p, cy(0)); c.lineTo(p, cy(N - 1)); c.moveTo(cx(0), q); c.lineTo(cx(N - 1), q);
  }
  c.stroke();
  c.fillStyle = th.star;
  const m = (N - 1) / 2, s = 3, e = N - 4;
  [[s, s], [e, s], [m, m], [s, e], [e, e]].forEach(([i, j]) => { c.beginPath(); c.arc(cx(i), cy(j), Math.max(2, cell * 0.09), 0, Math.PI * 2); c.fill(); });

  // 胜利连线
  if (G.winLine) {
    const a = G.winLine[0], b = G.winLine[G.winLine.length - 1];
    c.strokeStyle = 'rgba(255,200,60,' + (0.45 + 0.2 * Math.sin(t / 180)) + ')';
    c.lineWidth = cell * 0.85; c.lineCap = 'round';
    c.beginPath(); c.moveTo(cx(a[0]), cy(a[1])); c.lineTo(cx(b[0]), cy(b[1])); c.stroke();
  }
  // 最后一手标记
  if (lastMove) {
    const lx = cx(lastMove[0]), ly = cy(lastMove[1]), lr = cell * (0.48 + 0.015 * Math.sin(t / 300));
    c.fillStyle = 'rgba(255,255,255,0.22)'; c.beginPath(); c.arc(lx, ly, lr, 0, Math.PI * 2); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = 3.5; c.stroke();
    c.strokeStyle = 'rgba(255,120,150,0.9)'; c.lineWidth = 2; c.stroke();
  }
  // 棋子：每颗都是一只完整的猫/狗，品种和身体长度跟着连子数变
  const r = cell * 0.4;
  let wl = null;
  if (G.winLine) { wl = {}; G.winLine.forEach(([i, j], n) => { wl[j * N + i] = n; }); }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const p = G.board[j][i]; if (!p) continue;
    if (i < cam.l - 2 || j < cam.t - 2 || i > cam.l + cam.s + 1 || j > cam.t + cam.s + 1) continue; // 视野外不画
    const k = j * N + i, tier = tiers[j][i];
    // 呼吸：以脚底为支点，变高的同时变窄一点
    const br = 0.022 * Math.sin(t / 800 + i * 0.7 + j * 1.3);
    let sx = 1 - br * 0.6, sy = 1 + br, dy = 0, q = 0;
    const pa = placedAt[k];
    if (pa != null && t - pa < 1100) {
      const a = t - pa;
      if (a < DROP_MS) { const f = a / DROP_MS; dy = -cell * 0.5 * (1 - f * f); sx *= 0.86 + 0.08 * f; sy *= 1.14; c.globalAlpha = Math.min(1, f * 2.5); } // 从上面掉下来，拉得细长
      else q += jelly(a - DROP_MS, 0.42); // 落地压扁，再弹回来
    }
    const pp = popAt[k]; if (pp != null) q -= jelly(t - pp, 0.26);      // 连子升级：往上一蹿
    const nd = nudgeAt[k]; if (nd != null) q += jelly(t - nd, 0.1);    // 旁边有子落下：跟着晃一下
    sx *= 1 + q; sy *= 1 - q;
    if (wl && wl[k] != null) { // 赢的那一排：挨个蹦起来
      const ph = (t - winAt) / 190 - wl[k] * 0.9, up = Math.max(0, Math.sin(ph)), dn = Math.max(0, -Math.sin(ph));
      dy -= up * cell * 0.26; sx *= 1 - 0.07 * up + 0.1 * dn * dn; sy *= 1 + 0.1 * up - 0.12 * dn * dn;
    }
    drawPet(cx(i), cy(j) + dy, r, p, tier, { t: t + k * 137, sx, sy });
    c.globalAlpha = 1;
  }
  // 鼠标悬停预览
  if (ghost && !G.board[ghost[1]][ghost[0]] && canHumanMove()) {
    G.board[ghost[1]][ghost[0]] = G.turn;
    const tier = tierAt(G.board, ghost[0], ghost[1]);
    G.board[ghost[1]][ghost[0]] = EMPTY;
    drawPet(cx(ghost[0]), cy(ghost[1]), r, G.turn, tier, { t, alpha: 0.5 });
  }
  // 草地边缘往里一点点暗下去，像草皮的厚度
  c.strokeStyle = 'rgba(70,120,45,0.16)'; c.lineWidth = 12; rr(bx, by, S, S, 18); c.stroke();
  c.restore();
  c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = 2; rr(bx + 1, by + 1, S - 2, S - 2, 17); c.stroke();
}
function drawOverlay(t) {
  L.card = null;
  if (!G.winner || overlayHidden || t - winAt < 700) return;
  const a = Math.min(1, (t - winAt - 700) / 250);
  c.fillStyle = 'rgba(60,35,20,' + 0.35 * a + ')'; c.fillRect(0, 0, W, H);
  // 结算卡：上面是胜利方的开心动画，下面只有一个“再来一局”
  // 卡片按 280×236 设计，平板上整体放大 L.ui 倍
  const u = L.ui, ccy = L.board.y + L.board.size / 2;
  const w = Math.min(280, L.colW / u - 48), h = 236, x = (W - w) / 2, y = ccy - h / 2;
  c.save(); c.globalAlpha = a;
  c.translate(W / 2, ccy); c.scale(u, u); c.translate(-W / 2, -ccy);
  c.fillStyle = 'rgba(120,70,40,0.22)'; rr(x, y + 6, w, h, 24); c.fill(); // 卡片的厚度
  c.fillStyle = '#fffaf2'; rr(x, y, w, h, 24); c.fill(); c.strokeStyle = '#f0cfa8'; c.lineWidth = 2; c.stroke();
  // 卡片里：赢了有一圈慢慢转的阳光，四角撒几个爪印
  c.save(); rr(x + 2, y + 2, w - 4, h - 4, 22); c.clip();
  if (G.winner === CAT) {
    c.save(); c.translate(W / 2, y + 84); c.rotate(t / 4200); c.fillStyle = 'rgba(255,214,110,0.22)';
    for (let k = 0; k < 10; k++) { c.rotate(Math.PI / 5); c.beginPath(); c.moveTo(0, 0); c.lineTo(-16, -170); c.lineTo(16, -170); c.closePath(); c.fill(); }
    c.restore();
  }
  c.fillStyle = 'rgba(240,190,150,0.28)';
  [[18, 20, -0.5], [w - 20, 26, 0.5], [22, h - 22, 0.3], [w - 22, h - 26, -0.4]].forEach(([px, py, a]) => { c.save(); c.translate(x + px, y + py); c.rotate(a); paw(0, 0, 9); c.restore(); });
  c.restore();
  c.fillStyle = 'rgba(240,210,170,0.35)'; c.beginPath(); c.ellipse ? c.ellipse(W / 2, y + 128, w * 0.36, 10, 0, 0, Math.PI * 2) : c.arc(W / 2, y + 128, 10, 0, Math.PI * 2); c.fill();
  const tt = t - winAt;
  if (G.winner === CAT) PetArt.drawCatLick(c, W / 2 - 12, y + 84, 40, PetArt.breedForTier(CAT, LINEUP, 5), tt);
  else if (G.winner === DOG) PetArt.drawDogSleep(c, W / 2 - 18, y + 88, 36, PetArt.breedForTier(DOG, LINEUP, 5), tt);
  else { drawPet(W / 2 - 50, y + 92, 28, CAT, 3, { t }); drawPet(W / 2 + 40, y + 92, 28, DOG, 3, { t }); } // 平局：并排坐着
  const bw = 160, bx = W / 2 - bw / 2, by = y + 160;
  c.fillStyle = '#e8798f'; rr(bx, by + 4, bw, 50, 25); c.fill(); // 按钮的厚度
  const bg = c.createLinearGradient(0, by, 0, by + 50); bg.addColorStop(0, '#ffb5c4'); bg.addColorStop(1, '#ff93a8');
  c.fillStyle = bg; rr(bx, by, bw, 50, 25); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.35)'; rr(bx + 10, by + 5, bw - 20, 14, 7); c.fill();
  c.fillStyle = '#fff'; c.font = 'bold 18px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText('再来一局', W / 2, by + 26);
  c.restore();
  const sx = v => W / 2 + (v - W / 2) * u, sy = v => ccy + (v - ccy) * u;
  L.card = { x: sx(x), y: sy(y), w: w * u, h: h * u, btn: { x: sx(bx), y: sy(by), w: bw * u, h: 50 * u } };
}

let lastT = now();
function frame() {
  const t = now(), dt = Math.min(0.05, (t - lastT) / 1000); lastT = t;
  stepParticles(dt); stepCam(t, dt);
  c.setTransform(DPR, 0, 0, DPR, 0, 0);
  drawBackground(); drawHeader(t); drawBoard(t); drawParticles(); drawOverlay(t);
  P.raf(frame);
}

// ================= 输入 =================
const hit = (r, x, y) => r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
function cellAt(px, py) {
  const { x, y, size } = L.board;
  if (px < x - 8 || py < y - 8 || px > x + size + 8 || py > y + size + 8) return null; // 外框以外不算
  const i = Math.floor(cam.l + (px - x) / cellPx()), j = Math.floor(cam.t + (py - y) / cellPx());
  return inB(i, j) ? [i, j] : null;
}
// 单指点击 = 落子 / 按钮；双指 = 缩放和移动视角，放开 3 秒后自动恢复
let pressPt = null, fingers = {};
let pinched = false; // 这一轮触摸里出现过双指：松手后不落子
const touchCount = () => Object.keys(fingers).length;
const touching = () => touchCount() > 0;
function onPress(px, py, id) {
  Sfx.unlock(); // 浏览器/小游戏都要在触摸里启动音频
  if (!touching()) pinched = now() < holdUntil; // 保持期间再按住，视角也别动
  fingers[id || 0] = { x: px, y: py };
  if (touchCount() === 1) pressPt = { x: px, y: py, cell: cellAt(px, py) }; // 按下时就定好格子，镜头在动也不会落偏
  else { pressPt = null; ghost = null; if (!L.card) pinched = true; }
}
function onMove(px, py, id) {
  const f = fingers[id || 0]; if (!f) return;
  const ids = Object.keys(fingers);
  if (ids.length < 2 || L.card) { f.x = px; f.y = py; return; }
  const a = fingers[ids[0]], b = fingers[ids[1]];
  const ox = (a.x + b.x) / 2, oy = (a.y + b.y) / 2, od = Math.hypot(a.x - b.x, a.y - b.y);
  f.x = px; f.y = py;
  if (f !== a && f !== b) return; // 第三根手指不参与
  zoomCam(ox, oy, (a.x + b.x) / 2, (a.y + b.y) / 2, Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)) / Math.max(10, od));
}
// 手指全部离开：双指操作过、或视角还在保持中，就从现在起再等 3 秒
function endTouch() { if (pinched) { holdUntil = now() + HOLD_MS; pinched = false; } }
function onCancel(id) {
  if (!fingers[id || 0]) return;
  delete fingers[id || 0]; pressPt = null;
  if (!touching()) endTouch();
}
function onRelease(px, py, isTouch, id) {
  if (!fingers[id || 0]) return;
  delete fingers[id || 0];
  if (touching()) return;
  endTouch();
  const st = pressPt; pressPt = null;
  if (st && Math.hypot(px - st.x, py - st.y) < 14) onDown(st.x, st.y, st.cell);
}
// 鼠标滚轮 / 触控板：以指针为中心缩放
function onWheel(px, py, dy) {
  if (L.card || !cellAt(px, py)) return;
  zoomCam(px, py, px, py, Math.exp(-clamp(dy, -120, 120) * 0.002)); ghost = null; holdUntil = now() + HOLD_MS;
}
function onDown(px, py, p) {
  if (L.card) { if (hit(L.card.btn, px, py)) restart(); else if (!hit(L.card, px, py)) overlayHidden = true; return; }
  if (P.exit && hit(L.icons.back, px, py)) { goBack(); return; }
  if (hit(L.icons.mute, px, py)) { toggleMute(); return; }
  if (hit(L.icons.restart, px, py)) { // 点一下就重开
    if (G.moves.length && !G.winner && mode === 'ai') recordResult(DOG); // 中途重开算输，防止快输时重开躲降级
    restart();
    return;
  }
  // 点一下就落子（鼠标悬停时仍有半透明预览）
  ghost = null;
  if (!p || !canHumanMove() || G.board[p[1]][p[0]]) return;
  doPlace(p[0], p[1]);
}
function onHover(px, py) { const p = cellAt(px, py); ghost = p && canHumanMove() && !G.board[p[1]][p[0]] ? p : null; }

layout();
P.raf(frame);
Sfx.greet(); // 进游戏 / 刷新时的开场音
return { onPress, onMove, onRelease, onCancel, onHover, onWheel, layout };
}
if (typeof module !== 'undefined' && module.exports) module.exports = { createCatDogGomoku: createGame_ };
root.createCatDogGomoku = createGame_;
})(typeof window !== 'undefined' ? window : (typeof GameGlobal !== 'undefined' ? GameGlobal : (typeof globalThis !== 'undefined' ? globalThis : {})));
