// 生成上架素材：?art=icon（1024×1024）或 ?art=cover（1080×1440，3:4）
// 直接复用游戏里的 PetArt 画法，保证和游戏内一模一样。
(function () {
  const A = PetArt, CAT = A.CAT, DOG = A.DOG;
  const art = (location.search.match(/art=(\w+)/) || [])[1] || 'icon';
  const W = art === 'icon' ? 1024 : 1080, H = art === 'icon' ? 1024 : 1440;
  const cv = document.getElementById('c'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d');
  const FONT = '"PingFang SC","Microsoft YaHei","Hiragino Sans GB",sans-serif';
  const pet = (x, y, R, kind, tier) => A.drawTier(c, x, y, R, kind, 0, tier, { t: 0, still: true });

  function rr(x, y, w, h, r) {
    c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  function heart(x, y, s) {
    c.beginPath(); c.moveTo(x, y + 0.6 * s);
    c.bezierCurveTo(x + 1.1 * s, y - 0.1 * s, x + 0.5 * s, y - 0.9 * s, x, y - 0.35 * s);
    c.bezierCurveTo(x - 0.5 * s, y - 0.9 * s, x - 1.1 * s, y - 0.1 * s, x, y + 0.6 * s); c.fill();
  }
  function paw(x, y, s, rot) {
    c.save(); c.translate(x, y); c.rotate(rot || 0);
    const o = (px, py, rx, ry) => { c.save(); c.translate(px, py); c.scale(rx, ry); c.beginPath(); c.arc(0, 0, 1, 0, Math.PI * 2); c.restore(); c.fill(); };
    o(0, s * 0.25, s * 0.5, s * 0.4);
    [[-0.5, -0.3], [-0.18, -0.62], [0.18, -0.62], [0.5, -0.3]].forEach(([a, b]) => o(a * s, b * s, s * 0.17, s * 0.21));
    c.restore();
  }
  function grass(x, y, w, h, seed) {
    let s = seed; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    const g = c.createLinearGradient(x, y, x + w, y + h); g.addColorStop(0, '#c4e39a'); g.addColorStop(1, '#a3cd76');
    c.fillStyle = g; c.fillRect(x, y, w, h);
    c.lineCap = 'round';
    const cols = ['rgba(118,168,78,0.5)', 'rgba(150,200,104,0.5)', 'rgba(205,232,160,0.5)'];
    for (let i = 0, n = w * h / 90; i < n; i++) {
      const px = x + r() * w, py = y + r() * h, l = 5 + r() * 7, a = -Math.PI / 2 + (r() - 0.5) * 0.9;
      c.strokeStyle = cols[(r() * 3) | 0]; c.lineWidth = 1.6;
      c.beginPath(); c.moveTo(px, py); c.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); c.stroke();
    }
    for (let i = 0; i < 10; i++) { // 小花
      const px = x + r() * w, py = y + r() * h;
      c.fillStyle = r() < 0.6 ? '#fff' : '#ffd9e4';
      for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; c.beginPath(); c.arc(px + Math.cos(a) * 4, py + Math.sin(a) * 4, 3, 0, Math.PI * 2); c.fill(); }
      c.fillStyle = '#ffd34d'; c.beginPath(); c.arc(px, py, 2.4, 0, Math.PI * 2); c.fill();
    }
  }
  function grid(x0, y0, cell, n, col) {
    c.strokeStyle = col; c.lineWidth = 2; c.beginPath();
    for (let i = 0; i < n; i++) { c.moveTo(x0 + i * cell, y0); c.lineTo(x0 + i * cell, y0 + (n - 1) * cell); c.moveTo(x0, y0 + i * cell); c.lineTo(x0 + (n - 1) * cell, y0 + i * cell); }
    c.stroke();
  }

  function icon() {
    grass(0, 0, W, H, 7);
    grid(-40, -40, 128, 10, 'rgba(62,104,38,0.28)');
    // 柔光
    const g = c.createRadialGradient(W / 2, H * 0.55, 50, W / 2, H * 0.55, W * 0.6);
    g.addColorStop(0, 'rgba(255,250,225,0.55)'); g.addColorStop(1, 'rgba(255,250,225,0)');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    // 地面阴影
    c.fillStyle = 'rgba(70,110,40,0.22)';
    c.save(); c.translate(W / 2, H * 0.80); c.scale(380, 46); c.beginPath(); c.arc(0, 0, 1, 0, Math.PI * 2); c.restore(); c.fill();
    pet(W * 0.33, H * 0.60, 205, CAT, 2);
    pet(W * 0.67, H * 0.60, 205, DOG, 2);
    c.fillStyle = '#ff8fa8'; heart(W / 2, H * 0.24, 62);
    c.fillStyle = 'rgba(255,255,255,0.9)'; heart(W * 0.40, H * 0.17, 26); heart(W * 0.61, H * 0.15, 20);
  }

  function cover() {
    const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#fff6e8'); g.addColorStop(1, '#fddcc6');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.fillStyle = 'rgba(214,160,120,0.16)';
    [[90, 120, 0.3], [990, 200, -0.4], [70, 1290, 0.6], [1000, 1360, -0.2], [960, 760, 0.5], [110, 700, -0.5]].forEach(([x, y, r]) => paw(x, y, 34, r));
    // 标题
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = '#6b4a3a'; c.font = 'bold 124px ' + FONT; c.fillText('猫狗五子棋', W / 2, 165);
    c.fillStyle = '#a0765c'; c.font = '46px ' + FONT; c.fillText('连得越长，猫猫狗狗变得越萌', W / 2, 270);

    // 棋盘
    const bx = 70, by = 350, bs = 940, n = 9, cell = bs / n, x0 = bx + cell / 2, y0 = by + cell / 2;
    c.save(); c.shadowColor = 'rgba(70,110,40,0.35)'; c.shadowBlur = 40; c.shadowOffsetY = 14;
    c.fillStyle = '#8dbd5d'; rr(bx - 14, by - 14, bs + 28, bs + 28, 40); c.fill(); c.restore();
    c.save(); rr(bx, by, bs, bs, 30); c.clip(); grass(bx, by, bs, bs, 11); c.restore();
    grid(x0, y0, cell, n, 'rgba(62,104,38,0.45)');
    // 一局：黑猫斜线连成五子（品种跟着连子数），白狗在旁边围堵
    const P = (i, j) => [x0 + i * cell, y0 + j * cell];
    const win = [[2, 6], [3, 5], [4, 4], [5, 3], [6, 2]];
    const [a, b] = [P(2, 6), P(6, 2)];
    c.strokeStyle = 'rgba(255,205,70,0.6)'; c.lineWidth = cell * 0.8; c.lineCap = 'round';
    c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke();
    const dogs = [[[3, 6], 3], [[4, 6], 3], [[5, 6], 3], [[5, 4], 2], [[6, 4], 2], [[2, 3], 1], [[7, 5], 1]];
    const cats = [[[2, 5], 1], [[6, 6], 1]];
    const R = cell * 0.4;
    dogs.forEach(([p, t]) => { const q = P(p[0], p[1]); pet(q[0], q[1], R, DOG, t); });
    cats.forEach(([p, t]) => { const q = P(p[0], p[1]); pet(q[0], q[1], R, CAT, t); });
    win.forEach(([i, j]) => { const q = P(i, j); pet(q[0], q[1], R, CAT, 5); });
    c.fillStyle = '#ff8fa8'; heart(P(7, 1)[0], P(7, 1)[1] - 10, 30); heart(P(1, 7)[0] + 20, P(1, 7)[1], 22);
    c.fillStyle = '#ffd54d'; heart(P(8, 2)[0] - 20, P(8, 2)[1] + 30, 18);

    // 品种进化条：连 1 → 5 子
    // 只放猫：连 1→5 子，身体越来越长，中间用小箭头
    const sy = 1368, xs = [140, 315, 500, 700, 915];
    c.fillStyle = 'rgba(255,255,255,0.75)'; rr(50, 1312, W - 100, 108, 54); c.fill();
    for (let k = 1; k <= 5; k++) pet(xs[k - 1] - (k - 1) * 12, sy, 32, CAT, k);
    c.strokeStyle = 'rgba(200,140,110,0.7)'; c.lineWidth = 5; c.lineCap = 'round'; c.lineJoin = 'round';
    [222, 400, 595, 800].forEach(x => { c.beginPath(); c.moveTo(x - 7, sy - 12); c.lineTo(x + 5, sy); c.lineTo(x - 7, sy + 12); c.stroke(); });
  }

  (art === 'icon' ? icon : cover)();
  document.title = 'ready';
})();
