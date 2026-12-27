/*
 * 猫狗五子棋 · 游戏核心（网页 / 小红书小程序 / 微信小游戏共用）
 * 全部 UI 画在一块 canvas 上。平台相关的东西都从参数 P 传进来：
 *   P.canvas, P.ctx            主画布和 2d 上下文
 *   P.now()                    毫秒时间
 *   P.size() -> {w, h, dpr}    逻辑尺寸
 *   P.safeTop()                顶部安全区（小程序胶囊下方）
 *   P.store.get/set            本地存储
 *   P.makeCanvas(w, h, key)    离屏画布（棋盘贴图）；没有就直接用草地原图
 *   P.raf(fn)                  下一帧
 *   P.exit                     退出函数；没有就不显示返回键
 *   P.onResize(W, H)           可选：布局后回调
 *   P.haptic(kind)             可选：'place' / 'win' 时的触感反馈
 *   P.moves                    可选：接着下的棋谱 [[x, y], …]，黑猫先、轮流下（抖音兴趣卡落地页用）
 *   P.opening                  可选：棋谱里有几手是开局自动摆好的，不算玩家下的，也不能悔掉
 *   P.undoLeft                 可选：接着下的这一局还能悔几次
 *   P.startLevel               可选：本机还没有难度记录时，从第几级开始
 *   P.onChange(moves, winner, { opening, undoLeft })  可选：每次落子、悔棋、重开后回调，用来存进度
 *   P.PetArt, P.Sfx            美术和音效模块
 * 返回 { onPress, onMove, onRelease, onCancel, onHover, onWheel, layout, suspend, resume }，由平台把触摸 / 鼠标事件转进来。
 * suspend() 停下画面和白狗的思考；resume({ canvas, ctx }) 接着跑，页面回来后画布换了新的就传进来。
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
let cv = P.canvas;
let c = P.ctx;
const now = P.now;
const sysSize = P.size;
const safeTop = P.safeTop || (() => 0);
const PetArt = P.PetArt, Sfx = P.Sfx;

const ART = P.artBase == null ? 'art/' : P.artBase;
const arts = {};
let tex = null;
function img(name) {
  let a = arts[name];
  if (!a) {
    a = arts[name] = { im: null, ok: false };
    if (P.loadImage) try { a.im = P.loadImage(ART + name, () => { a.ok = true; if (name === 'grass.jpg') tex = null; }); } catch (e) { }
  }
  return a.ok && a.im && a.im.width ? a.im : null;
}
const ART_FILES = ['bg.jpg', 'grass.jpg', 'frame.png', 'title.png', 'card.png', 'head_cat.png', 'head_dog.png', 'win_cat.png', 'win_dog.png', 'win_draw.png',
  'icon_back.png', 'icon_sound.png', 'icon_muted.png', 'icon_restart.png', 'fx_ring.png', 'fx_sparkle.png', 'fx_star.png', 'fx_twinkle.png', 'fx_zz.png',
  'fx_heart1.png', 'fx_heart2.png', 'fx_heart3.png', 'fx_heart4.png', 'fx_conf1.png', 'fx_conf2.png', 'fx_conf3.png', 'fx_conf4.png']
  .concat([1, 2, 3, 4, 5].map(i => 'cat' + i + '.png'), [1, 2, 3, 4, 5].map(i => 'dog' + i + '.png'));
ART_FILES.forEach(img);

// ================= 规则 =================
const N = 15;
const EMPTY = 0, CAT = 1, DOG = 2;           // 黑猫先手，白狗后手
const DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]];
const NAME = { [CAT]: '黑猫', [DOG]: '白狗' };
const RESULT = { [CAT]: '黑猫赢啦', [DOG]: '白狗赢了', [-1]: '谁也没赢' };

function createGame() {
  return { board: Array.from({ length: N }, () => new Array(N).fill(EMPTY)), turn: CAT, moves: [], winner: 0, winLine: null };
}
const FULL = { x: 0, y: 0, n: N };
let zone = FULL;
const inB = (x, y) => x >= zone.x && y >= zone.y && x < zone.x + zone.n && y < zone.y + zone.n;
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
  if (!g.winner && g.moves.length === zone.n * zone.n) g.winner = -1; // 平局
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
// 0~4：防守权重降低、偶尔“没看见”对手的威胁；6~10：在候选点上做 2~6 步的 alpha-beta 搜索
function aiParams(lv) {
  return {
    defW: lv < 5 ? 0.55 + 0.09 * lv : 1,
    blunder: lv < 5 ? [0.42, 0.34, 0.25, 0.17, 0.08][lv] : 0,
    seeWin: lv <= 1 ? 0.8 : 1,
    // 只用偶数步：奇数步停在自己落子之后，看不到对方接着连成两头空的四只
    depth: [0, 0, 0, 0, 0, 0, 2, 2, 4, 4, 6][lv],
    width: [0, 0, 0, 0, 0, 0, 10, 7, 8, 6, 4][lv], // 候选点少一点反而更准，用自我对局量过
  };
}
function rankMoves(b, me, defW, noise) {
  const op = 3 - me, mid = (N - 1) / 2, list = [];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (b[y][x] || !inB(x, y) || !hasNeighbor(b, x, y, 2)) continue;
    const att = evalPoint(b, x, y, me);
    const s = att * 1.1 + evalPoint(b, x, y, op) * defW - (Math.abs(x - mid) + Math.abs(y - mid)) * 0.5 + Math.random() * noise;
    list.push({ x, y, s, win: att >= 1e6 });
  }
  return list.sort((p, q) => q.s - p.s);
}
// 整盘评估：数每个 5 格窗口里只有一方棋子的情况，子越多分越高（自然覆盖跳三、跳四）
const WIN_W = [0, 1, 12, 150, 3000, 1e7];
function evalBoard(b, side) {
  let ms = 0, os = 0, myFour = false, opFour = 0;
  for (const [dx, dy] of DIRS) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const ex = x + dx * 4, ey = y + dy * 4; if (!inB(x, y) || !inB(ex, ey)) continue;
    let m = 0, o = 0;
    for (let k = 0; k < 5; k++) { const v = b[y + dy * k][x + dx * k]; if (v === side) m++; else if (v) o++; }
    if (m && !o) { ms += WIN_W[m]; if (m === 4) myFour = true; } else if (o && !m) { os += WIN_W[o]; if (o === 4) opFour++; }
  }
  if (myFour) return 5e6; // 轮到自己且有冲四：下一手就赢
  if (opFour > 1) return -4e6; // 对方有两处冲四，只能堵一处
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

// ---- 难度进度：赢 1 局 +1，每 2 点升 1 级（10 胜到 5 级、20 胜到 10 级）；输一局降 1 级 ----
const savedProgress = parseInt(store.get('ai-progress'), 10);
let aiProgress = Math.max(0, Math.min(20, savedProgress >= 0 ? savedProgress : (P.startLevel || 0) * 2));
// 静音设置（左上角喇叭键），记在本地
let muted = store.get('muted') === '1';
if (Sfx.setMuted) Sfx.setMuted(muted);
function toggleMute() {
  muted = !muted; store.set('muted', muted ? '1' : '0');
  if (Sfx.setMuted) Sfx.setMuted(muted);
  if (!muted) Sfx.tierUp(3); // 打开声音时“叮”一下
}
const aiLevel = () => Math.min(10, Math.floor(aiProgress / 2));
const STREAK_ROWS = 5, STREAK_MIN = 2;
function readStreak() {
  try { const v = JSON.parse(store.get('streak')); if (v && v.n > 0 && typeof v.d === 'string') return { n: Math.floor(v.n), d: v.d }; } catch (e) { }
  return { n: 0, d: '' };
}
function readStreakTop() {
  try { const l = JSON.parse(store.get('streak-top')); if (Array.isArray(l)) return l.filter(r => r && r.n >= STREAK_MIN && typeof r.d === 'string').map(r => ({ n: Math.floor(r.n), d: r.d })).slice(0, STREAK_ROWS); } catch (e) { }
  return [];
}
let streak = readStreak(), streakTop = readStreakTop(), streakNote = '', streakAt = -1e9, ranking = false, rankAt = 0;
const today = () => { const d = new Date(); return d.getFullYear() + '.' + (d.getMonth() + 1) + '.' + d.getDate(); };
function streakRows() {
  const rows = streakTop.map(r => ({ n: r.n, d: r.d, live: false }));
  if (streak.n >= STREAK_MIN) rows.push({ n: streak.n, d: streak.d, live: true });
  return rows.sort((a, b) => b.n - a.n).slice(0, STREAK_ROWS);
}
function recordStreak(winner) {
  if (winner === CAT) {
    const best = streakTop.reduce((m, r) => Math.max(m, r.n), 0);
    streak = { n: streak.n + 1, d: today() };
    streakNote = streak.n < STREAK_MIN ? '' : streak.n + ' 连胜' + (streak.n > best ? ' · 新纪录' : '');
    streakAt = now();
  } else {
    if (streak.n >= STREAK_MIN) {
      streakNote = '连胜停在 ' + streak.n;
      streakTop = streakTop.concat([streak]).sort((a, b) => b.n - a.n).slice(0, STREAK_ROWS);
      store.set('streak-top', JSON.stringify(streakTop));
    }
    streak = { n: 0, d: '' };
  }
  store.set('streak', JSON.stringify(streak));
}
function recordResult(winner) {
  if (winner === CAT) aiProgress = Math.min(20, aiProgress + 1);
  else if (winner === DOG) aiProgress = Math.max(0, aiProgress - 2);
  else return; // 平局不变
  store.set('ai-progress', String(aiProgress));
  recordStreak(winner);
  if (P.onResult) P.onResult(winner);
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
// 棋子只有一个头，居中放在格子里；贴图没加载好时用代码画的头顶上
function drawPet(x, y, R, kind, tier, o) { if (!drawPetSprite(x, y, R, kind, tier, o || {})) PetArt.drawTier(c, x, y, R, kind, LINEUP, tier, Object.assign({}, o, { headOnly: true })); }
// 脸宽占贴图宽的比例（猫的胡须伸在脸外面，不算在内），由 tools/prep_art.py 量出来
const PET_FACE = { cat1: 0.863, cat2: 0.856, cat3: 0.839, cat4: 0.926, cat5: 0.967, dog1: 0.995, dog2: 0.994, dog3: 0.991, dog4: 0.989, dog5: 0.975 };
const PET_FX = { 4: 'fx_twinkle.png', 5: 'fx_heart2.png' };
const FACE_W = 2.1, FACE_H = 1.95; // 脸最宽、最高是半径的几倍
function drawPetSprite(x, y, R, kind, tier, o) {
  const n = (kind === CAT ? 'cat' : 'dog') + tier, im = img(n + '.png');
  if (!im) return false;
  const s = Math.min(FACE_W * R / (PET_FACE[n] * im.width), FACE_H * R / im.height), dw = im.width * s, dh = im.height * s;
  const face = dw * PET_FACE[n], T = o.t || 0;
  c.save(); c.translate(x, y + dh / 2);
  if (o.alpha != null) c.globalAlpha *= o.alpha;
  c.fillStyle = 'rgba(110,70,30,0.16)'; oval(0, -R * 0.02, face * 0.4 * (o.sx || 1), R * 0.13); c.fill();
  c.scale(o.sx || 1, o.sy || 1);
  const wp = (T % 6100) / 700, wig = o.still || wp >= 1 ? 0 : Math.sin(wp * Math.PI * 2) * 0.035 * (1 - wp);
  c.rotate(wig);
  c.drawImage(im, -dw / 2, -dh, dw, dh);
  const fi = PET_FX[tier] && !o.still && img(PET_FX[tier]);
  if (fi) {
    const fxX = -face * 0.46, fxY = -dh * 0.84;
    if (tier === 4) {
      const k = 0.55 + 0.55 * Math.sin(T / 240), z = R * 0.5 * k;
      c.save(); c.translate(fxX, fxY); c.rotate(T / 700); c.drawImage(fi, -z / 2, -z / 2, z, z); c.restore();
    } else {
      const f = (T % 1600) / 1600, z = R * 0.42 * (0.7 + 0.5 * f);
      c.save(); c.globalAlpha *= f < 0.15 ? f / 0.15 : 1 - (f - 0.15) / 0.85;
      c.translate(fxX + Math.sin(f * 7) * R * 0.08, fxY - f * R * 0.7); c.drawImage(fi, -z / 2, -z / 2, z, z * 0.85); c.restore();
    }
  }
  c.restore();
  return true;
}
const tierBreed = (kind, tier) => PetArt.breedOf(kind, PetArt.breedForTier(kind, LINEUP, tier));


// ================= 棋盘（草地） =================
function makeCanvas(w, h, key) { const k = P.makeCanvas(w, h, key); k.width = w; k.height = h; return k; }
function rng(seed) { return function () { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const THEME = { line: 'rgba(58,100,36,0.4)', star: 'rgba(52,90,30,0.72)', edge: '#8dbd5d', edgeTop: '#a9d67a', soil: '#b98d5e', soilDark: '#9c7347', shadow: 'rgba(90,70,40,0.3)' };
const FR = { w: 720, h: 625, x0: 44, y0: 30, x1: 676, y1: 522, soil: 0.45 };
const HOLE = [79,32,62,58,58,70,56,94,51,100,48,156,38,209,36,244,29,250,31,280,22,325,21,366,15,395,8,401,10,436,6,457,6,473,13,491,
  28,509,62,523,118,522,127,523,138,529,180,526,190,522,220,522,235,525,322,522,352,526,376,526,418,521,440,521,471,526,505,521,538,521,572,528,
  587,523,605,523,610,520,648,521,658,519,691,505,704,489,711,471,709,429,712,424,712,417,705,411,697,370,694,323,688,295,689,256,682,250,677,202,
  669,162,666,127,667,96,661,90,656,61,639,32,631,23,617,22,600,16,540,13,463,16,452,10,436,13,432,17,358,14,228,16,192,13,156,15,
  149,10,137,10,130,16,116,16,101,20];
// 边框下宽上窄，下边比棋盘宽出一格多，草地要比棋盘四周各多铺 1.5 格才盖得住
const texPad = () => 8 + L.board.cell * 1.5, texSize = () => L.board.size + texPad() * 2;
// 贴图多画一些像素，镜头拉近时也清楚（最大 2048）
function getTex() {
  if (tex) return tex;
  if (!P.makeCanvas) return img('grass.jpg');
  const S = texSize(), px = Math.min(2048, Math.ceil(S * DPR * N / SPAN_START)), k = makeCanvas(px, px, 0), g = k.getContext('2d');
  g.scale(px / S, px / S);
  const gi = img('grass.jpg');
  if (gi) g.drawImage(gi, 0, 0, S, S); else paintGrass(g, S, rng(1234));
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
// 悔棋：一局最多 UNDO_MAX 次；退出再进来接着下时，用掉的次数也接着算
const UNDO_MAX = 3;
let undoLeft = P.undoLeft >= 0 ? Math.min(UNDO_MAX, P.undoLeft) : UNDO_MAX;
let dealt = P.opening || 0; // 开局自动摆好的手数（从抖音兴趣卡过来的棋），不算玩家下的，也不能悔到它前面去
// 中途重开的确认框；双方一共不到 COUNT_MOVES 手就重开的，不算输赢
const COUNT_MOVES = 6;
let asking = false, askAt = 0;
// 棋盘下面的提示文字，只在局面变化时重新算
let tip = { text: '', warn: false }, tipAt = -1e9, zoomTipUntil = 0;
let aiTimer = null, aiThinking = false, winAt = 0, overlayHidden = false, boardAt = now() + 150, thumpAt = -1e9, iconAt = {};
let particles = [];
let W, H, DPR, L = {};
let view = P.view || null, counted = !(view && view.zone);
const SIDE_W = 250; // 横屏时棋盘右边至少要空出这么宽
const FONT = P.font || '"PingFang SC","Microsoft YaHei","Hiragino Sans GB",sans-serif';

function layout() {
  const s = sysSize(); W = s.w; H = s.h; DPR = Math.min(s.dpr, 3);
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  if (P.onResize) P.onResize(W, H);
  if (view) {
    tex = null;
    L = Object.assign({ x0: 0, colW: W, pad: 14, ui: 1 }, view.layout(kit));
    if (!cam) cam = camTarget();
    updateTip();
    return;
  }
  // 平板/大屏：棋盘尽量撑满，只受屏幕高度和 1000px 上限约束；标题和图标跟着放大
  const pad = 14, top0 = safeTop();
  const ui0 = Math.max(1, Math.min(1.5, Math.min(W, H) / 560)), headerH = Math.round(64 * ui0);
  const fw = FR.w / (FR.x1 - FR.x0), ftop = FR.y0 / (FR.y1 - FR.y0), fbot = (FR.h - FR.y1) / (FR.y1 - FR.y0) * FR.soil;
  // 棋盘下面两行：谁在下 + 提示文字，悔棋键。横屏放不下，就挪到棋盘右边
  const turnH = Math.round(46 * ui0), undoH = Math.round(50 * ui0), room = H - top0 - headerH - 12;
  const boardIn = rows => Math.min((Math.min(W, 1000) - 6) / fw, (room - rows) / (1 + ftop + fbot));
  const side = W > H && (W - boardIn(0) * fw) / 2 >= SIDE_W * ui0, rows = side ? 0 : turnH + undoH;
  const cell = Math.max(14, Math.floor((boardIn(rows) - 16) / N)), size = cell * N;
  const below = Math.round((size + 16) * fbot) + rows;
  const ui = Math.max(1, Math.min(1.5, size / 420));
  const colW = Math.min(W, size + pad * 2 + 16), x0 = (W - colW) / 2;
  const total = headerH + Math.round((size + 16) * (1 + ftop)) + below;
  let y = top0 + Math.max(0, (H - top0 - total) / 2);
  L = { x0, colW, pad, ui, headerY: y, headerH };
  y += headerH;
  L.board = { x: (W - size) / 2, y: y + 8 + Math.round((size + 16) * ftop), size, cell };
  const rowX = side ? (W + L.board.x + size * fw) / 2 : W / 2;
  const rowY = side ? L.board.y + size / 2 - (turnH + undoH) / 2 : L.board.y + size + 8 + Math.round((size + 16) * fbot);
  L.turn = { x: rowX, y: rowY + turnH * 0.5, h: turnH, ui: ui0 };
  const uw = Math.round(132 * ui0), uh = Math.round(36 * ui0);
  const sw = Math.round(96 * ui0), sg = Math.round(10 * ui0), ux = rowX - (uw + sg + sw) / 2, uy = rowY + turnH + (undoH - uh) * 0.6;
  L.undo = { x: ux, y: uy, w: uw, h: uh };
  L.streak = { x: ux + uw + sg, y: uy, w: sw, h: uh };
  const iy = L.headerY + headerH * 0.44, ir = Math.round(18 * ui);
  tex = null;
  const muteX = P.exit ? x0 + pad + ir * 2 + Math.round(10 * ui) : x0 + pad;
  if (!cam) cam = camTarget();
  L.icons = { back: { x: x0 + pad, y: iy - ir, w: ir * 2, h: ir * 2 }, mute: { x: muteX, y: iy - ir, w: ir * 2, h: ir * 2 }, restart: { x: x0 + colW - pad - ir * 2, y: iy - ir, w: ir * 2, h: ir * 2 } };
  updateTip();
}
// ================= 镜头 =================
// cam = 当前看到的正方形范围，单位是格：左上角 (l, t)，边长 s 格。棋盘外框大小不变，只改变里面显示多少格。
const SPAN_START = 9, SPAN_MIN = 5, VIEW_MARGIN = 2;
let cam = null, camV = { l: 0, t: 0, s: 0 }, holdUntil = 0, camMoving = false;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// 自动范围：从中央 9×9 开始，每颗子四周至少留 2 格，只会越来越大，最后是整个棋盘
function camTarget() {
  if (zone !== FULL) return { s: zone.n, l: zone.x, t: zone.y };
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
// 用户自己缩放过：一直保持他的视角（白狗落在画面外、分出胜负、重开时才放开）；否则用临界阻尼弹簧平滑回到自动范围（起步和停下都柔和）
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
  thumpAt = t + DROP_MS;
  if (G.winner || !inView(x, y)) holdUntil = 0; // 分出胜负、或这一手落在视野外：马上恢复视角
  if (G.winner) { winAt = t; overlayHidden = false; if (mode === 'ai' && counted) recordResult(G.winner); if (G.winner > 0) confetti(); Sfx.win(G.winner, 0.6); }
  else if (mode === 'ai' && G.turn === DOG) think(520);
  if (G.winner) asking = false;
  updateTip();
  changed();
  return true;
}
function think(ms) {
  aiThinking = true;
  aiTimer = setTimeout(() => { aiTimer = null; aiThinking = false; const m = aiMove(G, zone === FULL ? aiLevel() : Math.min(aiLevel(), 4)); if (m) doPlace(m[0], m[1]); }, ms);
}
// 接着下别处带来的棋谱：棋子按顺序落下，轮到白狗就让它想；已经分出胜负的只展示结果，不再记一次输赢
function loadMoves(list) {
  const t = now() + 450, gap = 45;
  for (const [x, y] of list) if (!place(G, x, y)) break;
  if (!G.moves.length) return;
  tiers = computeTiers(G.board);
  G.moves.forEach(([x, y], i) => { placedAt[y * N + x] = t + i * gap; });
  lastMove = G.moves[G.moves.length - 1].slice(0, 2);
  const end = t + G.moves.length * gap;
  if (G.winner) winAt = end;
  else if (G.turn === DOG) think(end - now() + 400);
}
// 局面变了就告诉外面存起来，退出再进来能接着下
function changed() { if (P.onChange) P.onChange(G.moves, G.winner, { opening: dealt, undoLeft }); }
// 悔一步：轮到自己时收回白狗和自己的最后一手；白狗还在想时只收回自己刚下的那一手
const undoCount = () => G.turn === CAT ? 2 : 1;
const canUndo = () => !G.winner && undoLeft > 0 && G.moves.length - undoCount() >= dealt;
function undo() {
  if (!canUndo()) return false;
  const n = undoCount();
  cancelAI();
  for (let i = 0; i < n; i++) {
    const [x, y] = G.moves[G.moves.length - 1], k = y * N + x;
    undoMove(G);
    delete placedAt[k]; delete popAt[k]; delete nudgeAt[k];
    landFx(x, y);
  }
  undoLeft--;
  tiers = computeTiers(G.board);
  lastMove = G.moves.length ? G.moves[G.moves.length - 1].slice(0, 2) : null; ghost = null;
  Sfx.tierUp(3);
  updateTip();
  changed();
  return true;
}
// ---- 提示文字：轮到谁、差一只就赢、该堵哪边 ----
// 有几个空格，下上去就能连成五只（FIVE）或者两头都空的四只（OPEN_FOUR）
const FIVE = 1e6, OPEN_FOUR = 6e4;
function countSpots(side, score) {
  const b = G.board;
  let n = 0;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!b[y][x] && inB(x, y) && hasNeighbor(b, x, y, 1) && evalPoint(b, x, y, side) >= score) n++;
  return n;
}
function tipNow() {
  if (G.winner) return { text: RESULT[G.winner], warn: false };
  if (G.turn === DOG) return { text: '白狗在想…', warn: false };
  if (countSpots(CAT, FIVE)) return { text: '再来一只就赢！', warn: true };
  const danger = countSpots(DOG, FIVE);
  if (danger > 1 && canUndo()) return { text: '堵不住了，悔一步试试', warn: true };
  if (danger) return { text: '小心，快堵住白狗', warn: true };
  // 三只两头都空：现在不堵，下一手就成了堵不住的四只。自己能先连成四只时不用提醒
  if (countSpots(DOG, OPEN_FOUR) && !countSpots(CAT, OPEN_FOUR)) return { text: '白狗有三只，先堵一头', warn: true };
  if (now() < zoomTipUntil) return { text: '双指可以放大棋盘', warn: false };
  return { text: G.moves.length <= dealt ? '连成五只黑猫就赢' : '轮到你了', warn: false };
}
function updateTip() {
  let next = tipNow();
  // 格子第一次缩到不好点的大小时，提醒一次可以放大
  if (next.text === '轮到你了' && L.board && L.board.size / camTarget().s < 24 && store.get('zoom-tip') !== '1') {
    store.set('zoom-tip', '1'); zoomTipUntil = now() + 6000; next = tipNow();
  }
  if (next.text !== tip.text) { tip = next; tipAt = now(); }
}
function cancelAI() { if (aiTimer) clearTimeout(aiTimer); aiTimer = null; aiThinking = false; }
// 点右上角重开：已经下过棋就先问一句，免得误点丢掉整局
function askRestart() {
  if (G.winner || G.moves.length <= dealt) { restart(); return; }
  asking = true; askAt = now(); ghost = null;
}
const countsAsLoss = () => G.moves.length - dealt >= COUNT_MOVES;
function giveUp() {
  if (countsAsLoss() && mode === 'ai' && counted) recordResult(DOG); // 中途重开算输，防止快输时重开躲降级
  restart();
}
// 返回 / 退出：小游戏里退出，网页里回到上一页
function goBack() { if (P.exit) P.exit(); }
function restart() { boardAt = now(); cancelAI(); G = createGame(); refit(); counted = zone === FULL; tiers = computeTiers(G.board); placedAt = {}; popAt = {}; nudgeAt = {}; lastMove = null; ghost = null; particles = []; holdUntil = 0; undoLeft = UNDO_MAX; dealt = 0; asking = false; ranking = false; streakNote = ''; zoomTipUntil = 0; updateTip(); changed(); }

// ================= 粒子 =================
// 小爱心跟着棋盘走：位置用格坐标（grid: true），速度仍是像素
function burst(x, y, n) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, v = 60 + Math.random() * 40;
    particles.push({ grid: true, x, y, ox: 0, oy: 0, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 0, life: 0, max: 0.55, type: 'heart', spr: 'fx_heart' + (1 + i % 4) + '.png', color: '#ff9fb2', size: 4 + Math.random() * 2 });
  }
}
// 落子：一圈白色涟漪 + 几颗小星星
function landFx(x, y) {
  particles.push({ grid: true, x, y, ox: 0, oy: 0, vx: 0, vy: 0, g: 0, life: 0, max: 0.42, type: 'ring', color: '#ffffff', size: 1 });
  for (let i = 0; i < 4; i++) {
    const a = Math.PI * (0.25 + i * 0.5) + (Math.random() - 0.5) * 0.5, v = 55 + Math.random() * 25;
    particles.push({ grid: true, x, y, ox: 0, oy: 0, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 0, life: 0, max: 0.45, type: 'star', spr: i % 2 ? 'fx_star.png' : 'fx_sparkle.png', color: '#fff8cf', size: 3 + Math.random() * 1.5, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 8 });
  }
}
function confetti() {
  const cols = ['#ff8fa3', '#ffd54d', '#8fd3ff', '#b9a7ff', '#9ee6a8'];
  for (let i = 0; i < 70; i++) {
    particles.push({ x: L.x0 + Math.random() * L.colW, y: -20 - Math.random() * 200, vx: (Math.random() - 0.5) * 40, vy: 60 + Math.random() * 80,
      g: 30, life: 0, max: 4, type: i % 2 ? 'heart' : 'paw', spr: i % 2 ? 'fx_heart' + (1 + i % 4) + '.png' : 'fx_conf' + (1 + (i >> 1) % 4) + '.png', color: cols[i % cols.length], size: 6 + Math.random() * 6,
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
    const sp = p.spr ? img(p.spr) : p.type === 'ring' ? img('fx_ring.png') : null;
    if (sp) {
      const f = p.life / p.max, z = p.type === 'ring' ? cellPx() * (0.38 + 0.4 * f) * 2.1 : p.size * 2.6 * (p.type === 'star' ? 1.2 - 0.5 * f : 1);
      c.drawImage(sp, -z / 2, -z / 2 * sp.height / sp.width, z, z * sp.height / sp.width);
    }
    else if (p.type === 'ring') { const f = p.life / p.max; c.strokeStyle = p.color; c.lineWidth = Math.max(0.5, 3 * (1 - f)); c.beginPath(); c.arc(0, 0, cellPx() * (0.38 + 0.4 * f), 0, Math.PI * 2); c.stroke(); }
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

function drawBackground(t) {
  const im = img('bg.jpg');
  if (im) {
    const k = Math.max(W / im.width, H / im.height) * 1.1, dw = im.width * k, dh = im.height * k;
    c.drawImage(im, (W - dw) / 2 + Math.sin(t / 9000) * (dw - W) * 0.4, (H - dh) / 2 + Math.cos(t / 11000) * (dh - H) * 0.4, dw, dh);
  } else {
    const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#fff7ea'); g.addColorStop(0.55, '#ffeeda'); g.addColorStop(1, '#fddcc8');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.fillStyle = 'rgba(255,255,255,0.28)';
    for (const [a, b, r] of BG_DOTS) { c.beginPath(); c.arc(a * W, b * H, r, 0, Math.PI * 2); c.fill(); }
  }
  BG_PAWS.forEach(([a, b, r, sz, kind], i) => {
    const sp = 1 / (70000 + i * 5000), yy = (((b - t * sp) % 1) + 1) % 1;
    c.save(); c.translate(a * W + Math.sin(t / 2300 + i) * 8, yy * (H + 40) - 20); c.rotate(r + Math.sin(t / 1700 + i * 2) * 0.3);
    if (kind === 0) { c.fillStyle = 'rgba(214,160,120,0.14)'; paw(0, 0, sz); }
    else if (kind === 1) { c.fillStyle = 'rgba(255,150,170,0.16)'; heart(0, 0, sz * 0.8); }
    else { c.fillStyle = 'rgba(255,200,90,0.2)'; star4(0, 0, sz * 0.8 * (0.8 + 0.25 * Math.sin(t / 500 + i))); }
    c.restore();
  });
}
function drawTitleArt(t, mid, ty, avail, maxH) {
  const ti = img('title.png'); if (!ti) return false;
  const th = Math.min(maxH, avail * ti.height / ti.width), tw = th * ti.width / ti.height, s = 1 + 0.018 * Math.sin(t / 420);
  c.save(); c.translate(mid, ty + th / 2 + Math.sin(t / 650) * th * 0.05); c.rotate(Math.sin(t / 1300) * 0.025); c.scale(s, 2 - s);
  c.drawImage(ti, -tw / 2, -th, tw, th); c.restore();
  return true;
}
function drawHeader(t) {
  const mid = W / 2, y = L.headerY;
  c.textAlign = 'center'; c.textBaseline = 'middle';
  const fs = Math.round(26 * L.ui), ty = y + L.headerH * 0.44;
  const ti = img('title.png');
  if (ti) {
    const left = L.icons.mute.x + L.icons.mute.w + 4, right = L.icons.restart.x - 4;
    drawTitleArt(t, mid, ty, Math.min(right - mid, mid - left) * 2, L.headerH * 0.95);
  } else {
    c.font = 'bold ' + fs + 'px ' + FONT;
    c.lineJoin = 'round'; c.strokeStyle = 'rgba(214,160,120,0.35)'; c.lineWidth = fs * 0.3; c.strokeText('猫狗五子棋', mid, ty + fs * 0.07);
    c.strokeStyle = '#ffffff'; c.lineWidth = fs * 0.24; c.strokeText('猫狗五子棋', mid, ty);
    c.fillStyle = '#6b4a3a'; c.fillText('猫狗五子棋', mid, ty);
    const hw = fs * 2.5, hr = fs * 0.44, hx = hw + hr * 1.7;
    if (mid - hx - hr * 1.3 > L.icons.mute.x + L.icons.mute.w + 2) {
      PetArt.draw(c, mid - hx, ty + hr * 0.1, hr, CAT, PetArt.breedForTier(CAT, LINEUP, 2), 3, { t, headOnly: true });
      PetArt.draw(c, mid + hx, ty + hr * 0.1, hr, DOG, PetArt.breedForTier(DOG, LINEUP, 3), 3, { t: t + 2100, headOnly: true });
    }
  }
  if (P.exit) drawIcon(L.icons.back, 'back', t, 'back');
  drawIcon(L.icons.mute, muted ? 'muted' : 'sound', t, 'mute');
  drawIcon(L.icons.restart, 'restart', t, 'restart');
}
function drawIcon(b, kind, t, id) {
  const im = img('icon_' + kind + '.png');
  if (im) {
    const pop = iconAt[id] != null ? jelly(t - iconAt[id], 0.3) : 0, ph = b.x * 0.07;
    const w = b.w * 1.15, h = w * im.height / im.width;
    c.save(); c.translate(b.x + b.w / 2, b.y + b.h / 2 + w * 0.5 + Math.sin(t / 720 + ph) * 1.3);
    c.rotate(Math.sin(t / 1100 + ph) * 0.05);
    c.scale(1 + pop, 1 - pop);
    c.drawImage(im, -w / 2, -w, w, h); c.restore();
    return;
  }
  const k = b.w / 36, x = 0, y = 0, r = 18;
  c.save(); c.translate(b.x + b.w / 2, b.y + b.h / 2); c.scale(k, k);
  c.fillStyle = 'rgba(214,160,120,0.35)'; c.beginPath(); c.arc(x, y + 2.5, r, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#fffdf8'; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
  c.strokeStyle = '#efd2b4'; c.lineWidth = 1.5; c.stroke();
  c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = 1.5; c.beginPath(); c.arc(x, y, r - 2.5, Math.PI * 1.1, Math.PI * 1.9); c.stroke();
  c.strokeStyle = '#6b4a3a'; c.lineWidth = 2.6; c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath();
  if (kind === 'back') { c.moveTo(x + 3, y - 7); c.lineTo(x - 4, y); c.lineTo(x + 3, y + 7); c.stroke(); }
  else if (kind === 'sound' || kind === 'muted') {
    c.fillStyle = '#6b4a3a'; c.lineWidth = 2;
    c.moveTo(x - 9, y - 3.5); c.lineTo(x - 5, y - 3.5); c.lineTo(x + 1, y - 8.5); c.lineTo(x + 1, y + 8.5); c.lineTo(x - 5, y + 3.5); c.lineTo(x - 9, y + 3.5); c.closePath();
    c.fill(); c.stroke();
    c.lineWidth = 2.4; c.beginPath();
    if (kind === 'sound') { c.arc(x + 2, y, 5, -0.8, 0.8); c.stroke(); c.beginPath(); c.arc(x + 2, y, 9.5, -0.85, 0.85); c.stroke(); }
    else { c.moveTo(x + 5, y - 4.5); c.lineTo(x + 11, y + 4.5); c.moveTo(x + 11, y - 4.5); c.lineTo(x + 5, y + 4.5); c.stroke(); }
  }
  else {
    const a0 = -Math.PI * 0.35, a1 = Math.PI * 1.45, rr2 = 7.5;
    c.arc(x, y, rr2, a0, a1); c.stroke();
    const ex = x + rr2 * Math.cos(a0), ey = y + rr2 * Math.sin(a0);
    c.fillStyle = '#6b4a3a'; c.beginPath(); c.moveTo(ex + 4.5, ey - 4.5); c.lineTo(ex + 3.5, ey + 3.5); c.lineTo(ex - 3.5, ey - 1.5); c.closePath(); c.fill();
  }
  c.restore();
}
function boardMotion(t) {
  const a = t - boardAt;
  let dy = 0, q = jelly(t - thumpAt, 0.012);
  if (a >= 0 && a < 260) { const f = a / 260; dy = -(1 - f * f) * L.board.size * 0.12; }
  else if (a >= 260) q += jelly(a - 260, 0.05);
  return { dy, q };
}
function drawBoard(t) {
  const { x, y, size, cell: cell0 } = L.board, cell = cellPx();
  const th = THEME, S = size + 16, bx = x - 8, by = y - 8;
  const fr = img('frame.png'), bm = boardMotion(t);
  c.save();
  c.translate(x + size / 2, by + S); c.scale(1 + bm.q, 1 - bm.q); c.translate(-x - size / 2, -(by + S) + bm.dy);
  const fsx = S / (FR.x1 - FR.x0), fsy = S / (FR.y1 - FR.y0), fx = bx - FR.x0 * fsx, fy = by - FR.y0 * fsy;
  if (!fr) {
    const lip = Math.round(7 * L.ui);
    c.save(); c.shadowColor = th.shadow; c.shadowBlur = 18; c.shadowOffsetY = 6;
    c.fillStyle = th.soilDark; rr(bx, by + lip, S, S, 18); c.fill(); c.restore();
    c.fillStyle = th.soil; rr(bx, by + lip - 2, S, S, 18); c.fill();
    const eg = c.createLinearGradient(0, by, 0, by + S); eg.addColorStop(0, th.edgeTop); eg.addColorStop(1, th.edge);
    c.fillStyle = eg; rr(bx, by, S, S, 18); c.fill();
  }
  const main = c, layer = view && boardLayer(fx, fy, fsx, fsy, bx, by, S, fr);
  if (layer) c = layer.g; else c.save();
  if (!layer && fr) { c.beginPath(); for (let i = 0; i < HOLE.length; i += 2) c[i ? 'lineTo' : 'moveTo'](fx + HOLE[i] * fsx, fy + HOLE[i + 1] * fsy); c.closePath(); }
  else if (!layer) rr(bx, by, S, S, 18);
  if (!layer) c.clip();
  const z = cell / cell0, grass = getTex();
  if (grass) c.drawImage(grass, x - (cam.l * cell0 + texPad()) * z, y - (cam.t * cell0 + texPad()) * z, texSize() * z, texSize() * z);
  else { c.fillStyle = '#b5dc85'; c.fillRect(bx - cell0, by - cell0, S + cell0 * 2, S + cell0 * 2); }
  drawGrassLight(t, bx, by, S);
  c.strokeStyle = th.line; c.lineWidth = Math.min(1.6, z);
  c.beginPath();
  for (let i = 0; i < N; i++) {
    const p = camMoving ? cx(i) : Math.round(cx(i)) + 0.5, q = camMoving ? cy(i) : Math.round(cy(i)) + 0.5;
    c.moveTo(p, cy(0)); c.lineTo(p, cy(N - 1)); c.moveTo(cx(0), q); c.lineTo(cx(N - 1), q);
  }
  c.stroke();
  c.fillStyle = th.star;
  const m = (N - 1) / 2, s = 3, e = N - 4;
  [[s, s], [e, s], [m, m], [s, e], [e, e]].forEach(([i, j]) => { c.beginPath(); c.arc(cx(i), cy(j), Math.max(2, cell * 0.09), 0, Math.PI * 2); c.fill(); });
  if (G.winLine) {
    const a = G.winLine[0], b = G.winLine[G.winLine.length - 1];
    c.strokeStyle = 'rgba(255,200,60,' + (0.45 + 0.2 * Math.sin(t / 180)) + ')';
    c.lineWidth = cell * 0.85; c.lineCap = 'round';
    c.beginPath(); c.moveTo(cx(a[0]), cy(a[1])); c.lineTo(cx(b[0]), cy(b[1])); c.stroke();
  }
  if (lastMove) {
    const lx = cx(lastMove[0]), ly = cy(lastMove[1]), lr = cell * (0.48 + 0.015 * Math.sin(t / 300));
    c.fillStyle = 'rgba(255,255,255,0.22)'; c.beginPath(); c.arc(lx, ly, lr, 0, Math.PI * 2); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = 3.5; c.stroke();
    c.strokeStyle = 'rgba(255,120,150,0.9)'; c.lineWidth = 2; c.stroke();
  }
  const r = cell * 0.4;
  let wl = null;
  if (G.winLine) { wl = {}; G.winLine.forEach(([i, j], n) => { wl[j * N + i] = n; }); }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const p = G.board[j][i]; if (!p) continue;
    if (i < cam.l - 2 || j < cam.t - 2 || i > cam.l + cam.s + 1 || j > cam.t + cam.s + 1) continue;
    const k = j * N + i, tier = tiers[j][i];
    const br = 0.022 * Math.sin(t / 800 + i * 0.7 + j * 1.3);
    let sx = 1 - br * 0.6, sy = 1 + br, dy = 0, q = 0;
    const pa = placedAt[k];
    if (pa != null && t < pa) continue; // 接着下的棋谱：一只一只落下来，还没轮到它
    if (pa != null && t - pa < 1100) {
      const a = t - pa;
      if (a < DROP_MS) { const f = a / DROP_MS; dy = -cell * 0.5 * (1 - f * f); sx *= 0.86 + 0.08 * f; sy *= 1.14; c.globalAlpha = Math.min(1, f * 2.5); }
      else q += jelly(a - DROP_MS, 0.42);
    }
    const pp = popAt[k]; if (pp != null) q -= jelly(t - pp, 0.26);
    const nd = nudgeAt[k]; if (nd != null) q += jelly(t - nd, 0.1);
    sx *= 1 + q; sy *= 1 - q;
    if (wl && wl[k] != null) {
      const ph = (t - winAt) / 190 - wl[k] * 0.9, up = Math.max(0, Math.sin(ph)), dn = Math.max(0, -Math.sin(ph));
      dy -= up * cell * 0.26; sx *= 1 - 0.07 * up + 0.1 * dn * dn; sy *= 1 + 0.1 * up - 0.12 * dn * dn;
    }
    drawPet(cx(i), cy(j) + dy, r, p, tier, { t: t + k * 137, sx, sy });
    c.globalAlpha = 1;
  }
  if (ghost && !G.board[ghost[1]][ghost[0]] && canHumanMove()) {
    G.board[ghost[1]][ghost[0]] = G.turn;
    const tier = tierAt(G.board, ghost[0], ghost[1]);
    G.board[ghost[1]][ghost[0]] = EMPTY;
    drawPet(cx(ghost[0]), cy(ghost[1]), r, G.turn, tier, { t, alpha: 0.5 });
  }
  if (!fr) { c.strokeStyle = 'rgba(70,120,45,0.16)'; c.lineWidth = 12; rr(bx, by, S, S, 18); c.stroke(); }
  if (layer) {
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'destination-in'; c.drawImage(layer.mask, 0, 0); c.globalCompositeOperation = 'source-over';
    c = main; c.drawImage(layer.k, layer.x, layer.y, layer.w, layer.h);
  } else c.restore();
  if (fr) {
    const sh = (FR.h - FR.y1) * fsy * FR.soil;
    c.drawImage(fr, 0, 0, FR.w, FR.y1, fx, fy, FR.w * fsx, FR.y1 * fsy);
    c.drawImage(fr, 0, FR.y1, FR.w, FR.h - FR.y1, fx, fy + FR.y1 * fsy - 0.5, FR.w * fsx, sh);
  } else { c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = 2; rr(bx + 1, by + 1, S - 2, S - 2, 17); c.stroke(); }
  c.restore();
}
let layerNow = null;
function boardLayer(fx, fy, fsx, fsy, bx, by, S, fr) {
  const key = [bx, by, S, DPR, !!fr].join();
  if (!layerNow || layerNow.key !== key) {
    const x = Math.floor(bx - S * 0.08), y = Math.floor(by - S * 0.08), w = Math.ceil(S * 1.16) + 2, h = w, pw = Math.ceil(w * DPR), ph = Math.ceil(h * DPR);
    const k = makeCanvas(pw, ph, 1), mask = makeCanvas(pw, ph, 2), g = k.getContext('2d'), m = mask.getContext('2d');
    m.setTransform(DPR, 0, 0, DPR, -x * DPR, -y * DPR); m.fillStyle = '#000'; m.beginPath();
    if (fr) for (let i = 0; i < HOLE.length; i += 2) m[i ? 'lineTo' : 'moveTo'](fx + HOLE[i] * fsx, fy + HOLE[i + 1] * fsy);
    else m.rect(bx, by, S, S);
    m.closePath(); m.fill();
    layerNow = { key, k, g, mask, x, y, w: pw / DPR, h: ph / DPR };
  }
  const g = layerNow.g;
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, layerNow.k.width, layerNow.k.height);
  g.setTransform(DPR, 0, 0, DPR, -layerNow.x * DPR, -layerNow.y * DPR);
  return layerNow;
}
let lights = null;
function lightSprites() {
  if (lights) return lights;
  const spot = (col, a) => {
    const k = makeCanvas(128, 128, 'spot' + a), g = k.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, 1, 1); g.clearRect(0, 0, 128, 128);
    const q = g.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, 'rgba(' + col + ',' + a + ')'); q.addColorStop(1, 'rgba(' + col + ',0)');
    g.fillStyle = q; g.fillRect(0, 0, 128, 128); return k;
  };
  const band = makeCanvas(384, 128, 'band'), g = band.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 1, 1); g.clearRect(0, 0, 384, 128);
  const q = g.createLinearGradient(160, 0, 224, 64); q.addColorStop(0, 'rgba(255,255,230,0)'); q.addColorStop(0.5, 'rgba(255,255,230,0.13)'); q.addColorStop(1, 'rgba(255,255,230,0)');
  g.fillStyle = q; g.fillRect(0, 0, 384, 128);
  return (lights = { dark: spot('60,110,40', 0.09), sun: spot('255,250,210', 0.16), band });
}
function drawLightSprites(t, bx, by, S) {
  const im = lightSprites();
  for (let k = 0; k < 3; k++) {
    const px = bx + ((((t / (26000 + k * 9000) + k * 0.37) % 1) * 1.6) - 0.3) * S, py = by + (0.18 + 0.32 * k) * S + Math.sin(t / 5000 + k) * S * 0.06, r = S * (0.22 + 0.06 * k);
    c.drawImage(k === 1 ? im.sun : im.dark, px - r, py - r, r * 2, r * 2);
  }
  const ph = (t % 8000) / 8000;
  if (ph < 0.4) c.drawImage(im.band, bx - S * 2 + ph / 0.4 * S * 2, by, S * 3, S);
}
function drawGrassLight(t, bx, by, S) {
  if (view) { drawLightSprites(t, bx, by, S); return; }
  for (let k = 0; k < 3; k++) {
    const px = bx + ((((t / (26000 + k * 9000) + k * 0.37) % 1) * 1.6) - 0.3) * S, py = by + (0.18 + 0.32 * k) * S + Math.sin(t / 5000 + k) * S * 0.06, r = S * (0.22 + 0.06 * k);
    const g = c.createRadialGradient(px, py, 0, px, py, r);
    const col = k === 1 ? '255,250,210' : '60,110,40';
    g.addColorStop(0, 'rgba(' + col + ',' + (k === 1 ? 0.16 : 0.09) + ')'); g.addColorStop(1, 'rgba(' + col + ',0)');
    c.fillStyle = g; c.fillRect(px - r, py - r, r * 2, r * 2);
  }
  const ph = (t % 8000) / 8000;
  if (ph < 0.4) {
    const u = bx - S * 0.5 + ph / 0.4 * S * 2, g = c.createLinearGradient(u - S * 0.25, by, u + S * 0.25, by + S * 0.5);
    g.addColorStop(0, 'rgba(255,255,230,0)'); g.addColorStop(0.5, 'rgba(255,255,230,0.13)'); g.addColorStop(1, 'rgba(255,255,230,0)');
    c.fillStyle = g; c.fillRect(bx, by, S, S);
  }
}
function drawTurn(t) { drawSides(t); drawUndo(t); drawStreak(t); }
function drawSides(t, note) {
  if (zoomTipUntil && t >= zoomTipUntil) { zoomTipUntil = 0; updateTip(); }
  const y = L.turn.y + boardMotion(t).dy, h = L.turn.h, mid = L.turn.x, u = L.turn.ui;
  // 两个头像的位置按最长的提示留够宽度，换文字时头像不会跟着跳
  const fs = Math.round(15 * u), gap = fs * 5.1 + h * 0.55;
  [[CAT, 'head_cat.png', -1], [DOG, 'head_dog.png', 1]].forEach(([side, name, dir]) => {
    const im = img(name);
    const on = G.winner ? G.winner === side : G.turn === side, win = G.winner === side;
    const ph = t / (win ? 180 : 260) + (side === DOG ? 1.3 : 0);
    const hop = on ? Math.abs(Math.sin(ph)) * h * (win ? 0.22 : 0.1) : 0;
    const think = side === DOG && aiThinking ? Math.sin(t / 150) * 0.18 : 0;
    const sz = h * (on ? 0.95 : 0.7) * (1 + 0.03 * Math.sin(t / 600 + dir));
    const hx = mid + dir * gap;
    c.save(); c.globalAlpha = on ? 1 : 0.5;
    c.fillStyle = 'rgba(110,70,30,0.15)'; oval(hx, y + h * 0.45, sz * 0.32 * (1 - hop / h), h * 0.07); c.fill();
    c.translate(hx, y + h * 0.42 - hop); c.rotate(think + Math.sin(t / 900 + dir) * 0.06);
    if (im) { const w = sz, hh = sz * im.height / im.width; c.drawImage(im, -w / 2, -hh, w, hh); }
    else PetArt.draw(c, 0, -sz * 0.45, sz * 0.4, side, PetArt.breedForTier(side, LINEUP, side === CAT ? 2 : 3), 3, { t, headOnly: true });
    c.restore();
  });
  const pop = 1 + jelly(t - tipAt, 0.12);
  c.save(); c.translate(mid, y + h * 0.08); c.scale(pop, 2 - pop);
  c.font = 'bold ' + fs + 'px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.lineJoin = 'round'; c.strokeStyle = 'rgba(255,253,248,0.9)'; c.lineWidth = fs * 0.28; c.strokeText(note || tip.text, 0, 0);
  c.fillStyle = tip.warn || note ? '#c93f5f' : '#6b4a3a'; c.fillText(note || tip.text, 0, 0);
  c.restore();
}
// 悔棋键：后面三个爪印是这一局还剩几次
function drawUndo(t) {
  const b = L.undo, u = L.turn.ui, fs = Math.round(15 * u), q = jelly(t - (iconAt.undo || -1e9), 0.2);
  c.save(); c.translate(b.x + b.w / 2, b.y + b.h / 2 + boardMotion(t).dy); c.scale(1 + q, 1 - q);
  const usable = canUndo();
  c.globalAlpha = usable ? 1 : 0.45;
  c.fillStyle = 'rgba(214,160,120,0.35)'; rr(-b.w / 2, -b.h / 2 + 3 * u, b.w, b.h, b.h / 2); c.fill();
  c.fillStyle = '#fffdf8'; rr(-b.w / 2, -b.h / 2, b.w, b.h, b.h / 2); c.fill();
  c.strokeStyle = '#efd2b4'; c.lineWidth = 1.5 * u; c.stroke();
  c.font = 'bold ' + fs + 'px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillStyle = '#6b4a3a'; c.fillText('悔一步', -b.w * 0.17, u * 0.5);
  for (let k = 0; k < UNDO_MAX; k++) { c.fillStyle = usable && k < undoLeft ? '#ff93a8' : 'rgba(107,74,58,0.18)'; paw(b.w * 0.14 + k * 15 * u, u, 6 * u); }
  c.restore();
}
function drawStreak(t) {
  const b = L.streak, u = L.turn.ui, fs = Math.round(15 * u), q = jelly(t - Math.max(iconAt.streak || -1e9, streakAt + 700), 0.2), on = streak.n >= STREAK_MIN;
  c.save(); c.translate(b.x + b.w / 2, b.y + b.h / 2 + boardMotion(t).dy); c.scale(1 + q, 1 - q);
  c.fillStyle = 'rgba(214,160,120,0.35)'; rr(-b.w / 2, -b.h / 2 + 3 * u, b.w, b.h, b.h / 2); c.fill();
  c.fillStyle = on ? '#fff3c9' : '#fffdf8'; rr(-b.w / 2, -b.h / 2, b.w, b.h, b.h / 2); c.fill();
  c.strokeStyle = on ? '#f3cf7a' : '#efd2b4'; c.lineWidth = 1.5 * u; c.stroke();
  c.fillStyle = '#ffc24a'; star4(-b.w * 0.31, u * 0.5, 7 * u);
  c.font = 'bold ' + fs + 'px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillStyle = '#6b4a3a'; c.fillText(on ? streak.n + ' 连胜' : '连胜榜', b.w * 0.07, u * 0.5);
  c.restore();
}
function drawStreakNote(x, y, w) {
  if (!streakNote) return;
  const bh = 26; c.font = 'bold 14px ' + FONT;
  const bw = c.measureText(streakNote).width + 28;
  c.save(); c.translate(x + w / 2, y);
  c.fillStyle = 'rgba(120,70,40,0.22)'; rr(-bw / 2, -bh / 2 + 3, bw, bh, bh / 2); c.fill();
  c.fillStyle = '#fffaf2'; rr(-bw / 2, -bh / 2, bw, bh, bh / 2); c.fill();
  c.strokeStyle = G.winner === CAT ? '#ffd76e' : '#bfe0f7'; c.lineWidth = 2; c.stroke();
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = G.winner === CAT ? '#d9603f' : '#6b4a3a'; c.fillText(streakNote, 0, 1);
  c.restore();
}
function drawRank(t) {
  L.rank = null;
  if (!ranking) return;
  const u = L.ui, a = Math.min(1, (t - rankAt) / 160), w = Math.min(290, W / u - 32), rowH = 36, rows = streakRows();
  const h = 66 + STREAK_ROWS * rowH + 84, ccy = L.board.y + L.board.size / 2;
  c.fillStyle = 'rgba(60,35,20,' + 0.35 * a + ')'; c.fillRect(0, 0, W, H);
  const pop = 1 - (1 - a) * 0.15 + jelly(t - rankAt - 60, 0.05), x = -w / 2, y = -h / 2;
  c.save(); c.globalAlpha = a; c.translate(W / 2, ccy); c.scale(u * pop, u * pop);
  c.fillStyle = 'rgba(120,70,40,0.22)'; rr(x, y + 6, w, h, 24); c.fill();
  c.fillStyle = '#fffaf2'; rr(x, y, w, h, 24); c.fill(); c.strokeStyle = '#f0cfa8'; c.lineWidth = 2; c.stroke();
  c.fillStyle = 'rgba(240,190,150,0.35)'; paw(x + 24, y + 26, 8); paw(-x - 24, y + 26, 8);
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillStyle = '#6b4a3a'; c.font = 'bold 19px ' + FONT; c.fillText('我的连胜榜', 0, y + 36);
  const medal = ['#ffd76e', '#d9e2ec', '#f2c29b'];
  for (let k = 0; k < STREAK_ROWS; k++) {
    const r = rows[k], ry = y + 66 + k * rowH, cy = ry + rowH / 2;
    if (r && r.live) { c.fillStyle = 'rgba(255,147,168,0.16)'; rr(x + 14, ry + 2, w - 28, rowH - 4, 12); c.fill(); }
    c.globalAlpha = a * (r ? 1 : 0.45);
    c.fillStyle = k < 3 ? medal[k] : '#f3e6d6'; c.beginPath(); c.arc(x + 38, cy, 12, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#6b4a3a'; c.font = 'bold 14px ' + FONT; c.textAlign = 'center'; c.fillText(String(k + 1), x + 38, cy + 1);
    c.textAlign = 'left'; c.font = 'bold 16px ' + FONT; c.fillText(r ? r.n + ' 连胜' : '—', x + 62, cy + 1);
    if (r) { c.textAlign = 'right'; c.font = (r.live ? 'bold ' : '') + '13px ' + FONT; c.fillStyle = r.live ? '#e8607f' : '#a58a78'; c.fillText(r.live ? '进行中' : r.d, -x - 24, cy + 1); }
    c.globalAlpha = a;
  }
  c.textAlign = 'center'; c.fillStyle = '#8a6a58'; c.font = '13px ' + FONT;
  c.fillText(rows.length ? '输一局，连胜就从头算' : streak.n ? '已经赢了 1 局，再赢一局就上榜' : '连赢两局就能上榜', 0, y + 66 + STREAK_ROWS * rowH + 14);
  const bw = 150, bh = 44, bx = -bw / 2, by = y + h - bh - 16;
  c.fillStyle = '#e8798f'; rr(bx, by + 3, bw, bh, bh / 2); c.fill();
  c.fillStyle = '#ff93a8'; rr(bx, by, bw, bh, bh / 2); c.fill();
  c.font = 'bold 16px ' + FONT;
  c.strokeStyle = 'rgba(214,90,120,0.6)'; c.lineWidth = 3; c.lineJoin = 'round'; c.strokeText('知道了', 0, by + bh / 2);
  c.fillStyle = '#fff'; c.fillText('知道了', 0, by + bh / 2);
  c.restore();
  L.rank = { x: W / 2 + x * u, y: ccy + y * u, w: w * u, h: h * u, btn: { x: W / 2 + bx * u, y: ccy + by * u, w: bw * u, h: bh * u } };
}
// 重开前的确认框
function drawAsk(t) {
  L.ask = null;
  if (!asking) return;
  const u = L.ui, a = Math.min(1, (t - askAt) / 160), w = Math.min(290, W / u - 32), h = 168, ccy = L.board.y + L.board.size / 2;
  c.fillStyle = 'rgba(60,35,20,' + 0.35 * a + ')'; c.fillRect(0, 0, W, H);
  const pop = 1 - (1 - a) * 0.15 + jelly(t - askAt - 60, 0.05), x = -w / 2, y = -h / 2;
  c.save(); c.globalAlpha = a; c.translate(W / 2, ccy); c.scale(u * pop, u * pop);
  c.fillStyle = 'rgba(120,70,40,0.22)'; rr(x, y + 6, w, h, 24); c.fill();
  c.fillStyle = '#fffaf2'; rr(x, y, w, h, 24); c.fill(); c.strokeStyle = '#f0cfa8'; c.lineWidth = 2; c.stroke();
  c.fillStyle = 'rgba(240,190,150,0.35)'; paw(x + 24, y + 26, 8); paw(-x - 24, y + 26, 8);
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillStyle = '#6b4a3a'; c.font = 'bold 19px ' + FONT; c.fillText('这局不下了？', 0, y + 40);
  c.fillStyle = '#8a6a58'; c.font = '14px ' + FONT; c.fillText(!countsAsLoss() ? '才刚开始，重开不算输赢' : streak.n >= STREAK_MIN ? '现在重开算白狗赢，' + streak.n + ' 连胜会断' : '现在重开，这局算白狗赢', 0, y + 70);
  const bw = (w - 48) / 2, bh = 46, by = y + h - bh - 20;
  const leave = { x: x + 18, y: by }, stay = { x: -x - 18 - bw, y: by };
  c.fillStyle = '#fffdf8'; rr(leave.x, by, bw, bh, bh / 2); c.fill(); c.strokeStyle = '#efd2b4'; c.lineWidth = 2; c.stroke();
  c.fillStyle = '#e8798f'; rr(stay.x, by + 3, bw, bh, bh / 2); c.fill();
  c.fillStyle = '#ff93a8'; rr(stay.x, by, bw, bh, bh / 2); c.fill();
  c.font = 'bold 16px ' + FONT;
  c.fillStyle = '#6b4a3a'; c.fillText('重新开局', leave.x + bw / 2, by + bh / 2);
  c.strokeStyle = 'rgba(214,90,120,0.6)'; c.lineWidth = 3; c.lineJoin = 'round'; c.strokeText('接着下', stay.x + bw / 2, by + bh / 2);
  c.fillStyle = '#fff'; c.fillText('接着下', stay.x + bw / 2, by + bh / 2);
  c.restore();
  const box = r => ({ x: W / 2 + r.x * u, y: ccy + r.y * u, w: bw * u, h: bh * u });
  L.ask = { x: W / 2 + x * u, y: ccy + y * u, w: w * u, h: h * u, leave: box(leave), stay: box(stay) };
}
// 结算图顶上的横幅：写清楚谁赢了，不挡中间的画
function drawResultName(x, y, w) {
  const text = RESULT[G.winner], bw = w * 0.52, bh = 38;
  c.save(); c.translate(x + w / 2, y + 4);
  c.fillStyle = 'rgba(120,70,40,0.25)'; rr(-bw / 2, -bh / 2 + 4, bw, bh, bh / 2); c.fill();
  c.fillStyle = G.winner === CAT ? '#ffd76e' : G.winner === DOG ? '#bfe0f7' : '#ffd0da'; rr(-bw / 2, -bh / 2, bw, bh, bh / 2); c.fill();
  c.strokeStyle = '#fffaf2'; c.lineWidth = 3; c.stroke();
  c.font = 'bold 19px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#6b4a3a'; c.fillText(text, 0, 1);
  c.restore();
}
function drawWinArt(t, tt, x, y, w, h) {
  const cxm = x + w / 2, base = y + h * 0.7;
  if (G.winner === CAT) {
    const im = img('win_cat.png'); if (!im) return false;
    const dh = h * 0.6, dw = dh * im.width / im.height, s = 1 + 0.025 * Math.sin(tt / 380);
    c.save(); c.translate(cxm, base); c.rotate(Math.sin(tt / 650) * 0.05); c.scale(2 - s, s); c.drawImage(im, -dw / 2, -dh, dw, dh); c.restore();
    const hi = img('fx_heart3.png');
    if (hi) for (let k = 0; k < 4; k++) {
      const f = ((tt / 1800) + k / 4) % 1, z = w * 0.07 * (0.6 + f * 0.6);
      c.save(); c.globalAlpha *= f < 0.2 ? f / 0.2 : 1 - (f - 0.2) / 0.8;
      c.translate(cxm + (k % 2 ? 1 : -1) * w * (0.2 + 0.05 * Math.sin(f * 6 + k)), base - h * (0.2 + f * 0.45)); c.rotate(Math.sin(f * 5 + k) * 0.3);
      c.drawImage(hi, -z / 2, -z / 2, z, z * hi.height / hi.width); c.restore();
    }
    return true;
  }
  if (G.winner === DOG) {
    const im = img('win_dog.png'); if (!im) return false;
    const dw = w * 0.78, dh = dw * im.height / im.width, b = Math.sin(tt / 700);
    c.save(); c.translate(cxm, base); c.rotate(Math.sin(tt / 1900) * 0.04); c.scale(1 - 0.015 * b, 1 + 0.04 * b); c.drawImage(im, -dw / 2, -dh, dw, dh); c.restore();
    const zi = img('fx_zz.png');
    if (zi) for (let k = 0; k < 2; k++) {
      const f = ((tt / 2400) + k / 2) % 1, z = w * 0.1 * (0.5 + f);
      c.save(); c.globalAlpha *= f < 0.15 ? f / 0.15 : 1 - (f - 0.15) / 0.85;
      c.translate(cxm - dw * 0.3 - f * w * 0.12, base - dh * 0.75 - f * h * 0.25); c.rotate(-0.2 + Math.sin(f * 6) * 0.15);
      c.drawImage(zi, -z / 2, -z / 2, z, z * zi.height / zi.width); c.restore();
    }
    return true;
  }
  const im = img('win_draw.png'); if (!im) return false;
  const dw = w * 0.74, dh = dw * im.height / im.width, hop = Math.max(0, Math.sin(tt / 260)) * (Math.floor(tt / (260 * Math.PI)) % 3 === 0 ? h * 0.03 : 0);
  c.save(); c.translate(cxm, base - hop); c.rotate(Math.sin(tt / 800) * 0.05); c.drawImage(im, -dw / 2, -dh, dw, dh); c.restore();
  const hi = img('fx_heart1.png');
  if (hi) { const f = (tt % 2000) / 2000, z = w * 0.08 * (0.4 + f); c.save(); c.globalAlpha *= 1 - f; c.translate(cxm, base - dh * (0.85 + f * 0.3)); c.drawImage(hi, -z / 2, -z / 2, z, z * hi.height / hi.width); c.restore(); }
  return true;
}
function drawOverlay(t) {
  L.card = null;
  if (!G.winner || overlayHidden || t - winAt < 700) return;
  const a = Math.min(1, (t - winAt - 700) / 250), ci = img('card.png');
  c.fillStyle = 'rgba(60,35,20,' + 0.35 * a + ')'; c.fillRect(0, 0, W, H);
  const u = L.ui, ccy = L.board.y + L.board.size / 2, tt = t - winAt;
  if (ci) {
    const w = Math.min(270, L.colW / u - 40), h = w * ci.height / ci.width, x = (W - w) / 2, y = ccy - h / 2;
    const pa = (t - winAt - 700) / 520, pop = pa < 1 ? 1 + Math.sin(pa * Math.PI * 1.5) * Math.exp(-pa * 3) * 0.35 - (1 - Math.min(1, pa * 3)) * 0.4 : 1;
    const fl = Math.sin(t / 900) * 2.5;
    c.save(); c.globalAlpha = a;
    c.translate(W / 2, ccy); c.scale(u * pop, u * pop); c.translate(-W / 2, -ccy + fl);
    c.drawImage(ci, x, y, w, h);
    c.save(); rr(x + w * 0.03, y + w * 0.03, w * 0.94, h * 0.66, 18); c.clip();
    c.save(); c.translate(W / 2, y + h * 0.4); c.rotate(t / 4200);
    c.fillStyle = G.winner === CAT ? 'rgba(255,214,110,0.2)' : G.winner === DOG ? 'rgba(150,205,255,0.2)' : 'rgba(255,170,190,0.18)';
    for (let k = 0; k < 10; k++) { c.rotate(Math.PI / 5); c.beginPath(); c.moveTo(0, 0); c.lineTo(-w * 0.07, -w); c.lineTo(w * 0.07, -w); c.closePath(); c.fill(); }
    c.restore(); c.restore();
    if (!drawWinArt(t, tt, x, y, w, h)) {
      if (G.winner === CAT) PetArt.drawCatLick(c, W / 2 - 12, y + h * 0.4, 40, PetArt.breedForTier(CAT, LINEUP, 5), tt);
      else if (G.winner === DOG) PetArt.drawDogSleep(c, W / 2 - 18, y + h * 0.42, 36, PetArt.breedForTier(DOG, LINEUP, 5), tt);
      else { drawPet(W / 2 - 50, y + h * 0.45, 28, CAT, 3, { t }); drawPet(W / 2 + 40, y + h * 0.45, 28, DOG, 3, { t }); }
    }
    drawResultName(x, y, w);
    drawStreakNote(x, y + h * 0.69, w);
    const BX = 148 / 480, BY = 394 / 526, BW = 184 / 480, BH = 66 / 526;
    const bw = w * BW, bh = h * BH, bx = x + w * BX, by = y + h * BY, ps = 1 + 0.04 * Math.sin(t / 240) + jelly(t - (iconAt.card || -1e9), 0.2);
    c.save(); c.translate(bx + bw / 2, by + bh / 2); c.scale(ps, 2 - ps);
    c.drawImage(ci, 140, 388, 200, 84, -bw / 2 - w * 8 / 480, -bh / 2 - h * 6 / 526, w * 200 / 480, h * 84 / 526);
    c.font = 'bold ' + Math.round(bh * 0.42) + 'px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineJoin = 'round'; c.strokeStyle = 'rgba(214,90,120,0.6)'; c.lineWidth = 3; c.strokeText('再来一局', 0, -bh * 0.04);
    c.fillStyle = '#fff'; c.fillText('再来一局', 0, -bh * 0.04);
    c.restore();
    c.restore();
    const sx = v => W / 2 + (v - W / 2) * u, sy = v => ccy + (v - ccy) * u;
    L.card = { x: sx(x), y: sy(y), w: w * u, h: h * u, btn: { x: sx(bx), y: sy(by), w: bw * u, h: bh * u } };
    return;
  }
  const w = Math.min(280, L.colW / u - 48), h = 236, x = (W - w) / 2, y = ccy - h / 2;
  c.save(); c.globalAlpha = a;
  c.translate(W / 2, ccy); c.scale(u, u); c.translate(-W / 2, -ccy);
  c.fillStyle = 'rgba(120,70,40,0.22)'; rr(x, y + 6, w, h, 24); c.fill();
  c.fillStyle = '#fffaf2'; rr(x, y, w, h, 24); c.fill(); c.strokeStyle = '#f0cfa8'; c.lineWidth = 2; c.stroke();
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
  if (G.winner === CAT) PetArt.drawCatLick(c, W / 2 - 12, y + 84, 40, PetArt.breedForTier(CAT, LINEUP, 5), tt);
  else if (G.winner === DOG) PetArt.drawDogSleep(c, W / 2 - 18, y + 88, 36, PetArt.breedForTier(DOG, LINEUP, 5), tt);
  else { drawPet(W / 2 - 50, y + 92, 28, CAT, 3, { t }); drawPet(W / 2 + 40, y + 92, 28, DOG, 3, { t }); }
  drawResultName(x, y, w);
  drawStreakNote(x, y + 142, w);
  const bw = 160, bx = W / 2 - bw / 2, by = y + 160;
  c.fillStyle = '#e8798f'; rr(bx, by + 4, bw, 50, 25); c.fill();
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
  if (view) { drawBackground(t); view.draw(kit, t); drawParticles(); return; }
  drawBackground(t); drawHeader(t); drawBoard(t); drawTurn(t); drawParticles(); drawOverlay(t); drawAsk(t); drawRank(t);
}
let loop = 0; // 每次开跑换一个号，旧的循环发现号变了就停
function run() {
  const id = ++loop, tick = () => { if (id !== loop) return; frame(); P.raf(tick); };
  lastT = now(); P.raf(tick);
}
function suspend() {
  loop++;
  if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
}
function resume(surface) {
  if (surface) { cv = surface.canvas; c = surface.ctx; tex = null; ART_FILES.forEach(name => { delete arts[name]; img(name); }); }
  fingers = {}; pressPt = null; pinched = false;
  layout(); run();
  if (aiThinking && !aiTimer) think(520);
}

// ================= 输入 =================
const hit = (r, x, y) => r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
function cellAt(px, py) {
  const { x, y, size } = L.board;
  if (px < x - 8 || py < y - 8 || px > x + size + 8 || py > y + size + 8) return null; // 外框以外不算
  const i = Math.floor(cam.l + (px - x) / cellPx()), j = Math.floor(cam.t + (py - y) / cellPx());
  return inB(i, j) ? [i, j] : null;
}
// 单指点击 = 落子 / 按钮；双指 = 缩放和移动视角，放开后保持
let pressPt = null, fingers = {};
let pinched = false; // 这一轮触摸里出现过双指：松手后不落子
const touchCount = () => Object.keys(fingers).length;
const touching = () => touchCount() > 0;
function onPress(px, py, id) {
  Sfx.unlock(); // 浏览器/小游戏都要在触摸里启动音频
  if (!touching()) pinched = now() < holdUntil; // 保持期间再按住，视角也别动
  fingers[id || 0] = { x: px, y: py };
  if (touchCount() === 1) pressPt = { x: px, y: py, cell: cellAt(px, py) }; // 按下时就定好格子，镜头在动也不会落偏
  else { pressPt = null; ghost = null; if (!L.card && !L.ask && !L.rank) pinched = true; }
}
function onMove(px, py, id) {
  const f = fingers[id || 0]; if (!f) return;
  const ids = Object.keys(fingers);
  if (ids.length < 2 || L.card || L.ask || L.rank) { f.x = px; f.y = py; return; }
  const a = fingers[ids[0]], b = fingers[ids[1]];
  const ox = (a.x + b.x) / 2, oy = (a.y + b.y) / 2, od = Math.hypot(a.x - b.x, a.y - b.y);
  f.x = px; f.y = py;
  if (f !== a && f !== b) return; // 第三根手指不参与
  zoomCam(ox, oy, (a.x + b.x) / 2, (a.y + b.y) / 2, Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)) / Math.max(10, od));
}
// 手指全部离开：双指操作过，就保持现在的视角
function endTouch() { if (pinched) { holdUntil = Infinity; pinched = false; } }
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
  if (L.card || L.ask || L.rank || !cellAt(px, py)) return;
  zoomCam(px, py, px, py, Math.exp(-clamp(dy, -120, 120) * 0.002)); ghost = null; holdUntil = Infinity;
}
function onDown(px, py, p) {
  if (view) { view.tap(kit, px, py, p); return; }
  if (L.rank) { if (hit(L.rank.btn, px, py) || !hit(L.rank, px, py)) ranking = false; return; }
  if (L.ask) {
    if (hit(L.ask.stay, px, py) || !hit(L.ask, px, py)) asking = false;
    else if (hit(L.ask.leave, px, py)) giveUp();
    return;
  }
  if (L.card) { if (hit(L.card.btn, px, py)) { iconAt.card = now(); restart(); } else if (!hit(L.card, px, py)) overlayHidden = true; return; }
  if (P.exit && hit(L.icons.back, px, py)) { iconAt.back = now(); goBack(); return; }
  if (hit(L.icons.mute, px, py)) { iconAt.mute = now(); toggleMute(); return; }
  if (hit(L.icons.restart, px, py)) { iconAt.restart = now(); askRestart(); return; }
  if (hit(L.undo, px, py)) { if (undo()) iconAt.undo = now(); return; }
  if (hit(L.streak, px, py)) { iconAt.streak = now(); ranking = true; rankAt = now(); ghost = null; return; }
  if (G.winner) { if (p && overlayHidden) { overlayHidden = false; winAt = Math.min(winAt, now() - 700); } return; } // 结算图关掉后，点棋盘再打开；还没弹出来时不抢
  // 点一下就落子（鼠标悬停时仍有半透明预览）
  ghost = null;
  if (!p || !canHumanMove() || G.board[p[1]][p[0]]) return;
  doPlace(p[0], p[1]);
}
function onHover(px, py) { const p = cellAt(px, py); ghost = p && canHumanMove() && !G.board[p[1]][p[0]] ? p : null; }

function refit() {
  const z = view && view.zone;
  zone = z && G.moves.every(([x, y]) => x >= z.x && y >= z.y && x < z.x + z.n && y < z.y + z.n) ? z : FULL;
}
function setView(v) {
  view = v; asking = false; ghost = null; holdUntil = 0; fingers = {}; pressPt = null; pinched = false;
  if (!v.zone && G.winner && !counted) restart();
  else { refit(); if (!v.zone) counted = true; }
  layout();
}
function resumeGame(moves, left) {
  if (G.moves.length || G.winner) return;
  undoLeft = left >= 0 ? Math.min(UNDO_MAX, left) : UNDO_MAX;
  loadMoves(moves); refit(); updateTip();
}
function reloadProgress(results) {
  const n = parseInt(store.get('ai-progress'), 10);
  aiProgress = n >= 0 ? Math.min(20, n) : 0;
  streak = readStreak(); streakTop = readStreakTop();
  results.forEach(recordResult);
}
const kit = {
  get c() { return c; }, get W() { return W; }, get H() { return H; }, get L() { return L; }, get font() { return FONT; },
  get winner() { return G.winner; }, get moveCount() { return G.moves.length; }, get asking() { return asking; },
  get tight() { return zone !== FULL; }, get undoLeft() { return undoLeft; }, get winAt() { return winAt; }, get streakNote() { return streakNote; },
  get streak() { return streak.n; }, get bestStreak() { return streakTop.reduce((m, r) => Math.max(m, r.n), streak.n); },
  FR, UNDO_MAX, now, rr, paw, star4, jelly, img, hit, canUndo, countsAsLoss,
  drawBoard, drawSides, drawTitleArt, drawWinArt, boardMotion,
  bump(id) { iconAt[id] = now(); }, bumpOf(id, t) { return jelly(t - (iconAt[id] == null ? -1e9 : iconAt[id]), 0.2); },
  restart, askRestart, giveUp, undo, stay() { asking = false; },
  play(p) { if (p && canHumanMove() && !G.board[p[1]][p[0]]) doPlace(p[0], p[1]); },
};
refit();
if (P.moves) loadMoves(P.moves);
layout();
run();
Sfx.greet(); // 进游戏 / 刷新时的开场音
return { onPress, onMove, onRelease, onCancel, onHover, onWheel, layout, suspend, resume, setView, resumeGame, reloadProgress };
}
if (typeof module !== 'undefined' && module.exports) module.exports = { createCatDogGomoku: createGame_ };
root.createCatDogGomoku = createGame_;
})(typeof window !== 'undefined' ? window : (typeof GameGlobal !== 'undefined' ? GameGlobal : (typeof globalThis !== 'undefined' ? globalThis : {})));
