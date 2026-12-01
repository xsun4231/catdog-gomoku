/*
 * 猫狗五子棋 · 棋子美术（纯 canvas 绘制，无图片资源）
 * PetArt.draw(ctx, x, y, R, kind, breedIndex, tier, opts)
 *   R    头部半径（像素），(x,y) 为头部中心
 *   kind 1 = 猫（黑色系） 2 = 狗（白色系）
 *   tier 1~5 连子数：身体随之“延展”变长，表情随之变化
 *   opts {t: 毫秒时间(动画), alpha, sx, sy}
 * 浏览器里挂到 window.PetArt；微信小游戏里 require('./pets.js')。
 */
(function (root) {
  'use strict';
  const CAT = 1, DOG = 2, TAU = Math.PI * 2, PI = Math.PI;

  // 低对比配色：猫是暖炭灰而不是纯黑，狗是奶油白而不是纯白，描边都用同色系深一档
  const BASE = {
    [CAT]: { body: '#5f5965', shade: '#4c4652', line: '#3b3541', inner: '#d99aa3', eye: '#f0cf6a', feat: '#f4e8d4', nose: '#e59ea8', muzzle: '#6f6875', paw: '#6a6370', mark: '#46404c', tan: '#e3c9a3' },
    [DOG]: { body: '#fbf5eb', shade: '#ece0cc', line: '#a3907d', inner: '#f0c6bd', eye: '#4d3c33', feat: '#5c4a40', nose: '#5c4a40', muzzle: '#fffaf3', paw: '#fffaf3', mark: '#6a5a52', tan: '#e2b88e' },
  };

  const CAT_BREEDS = [
    { id: 'siamese', name: '暹罗猫', tip: '重点色·蓝眼', ear: 'cat', tail: 'cat', mark: 'siamese', sleek: true, et: 0.22, eh: 0.96,
      pal: { body: '#8a7f87', shade: '#746a73', line: '#463e46', eye: '#7cc6f2', ear: '#4a424a', paw: '#4a424a', tail: '#4a424a', muzzle: '#4a424a' } },
    { id: 'fold', name: '折耳猫', tip: '向前折耳·圆脸', ear: 'fold', tail: 'cat', headW: 1.04, muzW: 1.15,
      pal: { body: '#64616d', shade: '#504d59', muzzle: '#75727e', paw: '#6e6b77', eye: '#f2b55c' } },
    { id: 'ash', name: '美国短毛猫', tip: '额头 M 字虎斑', ear: 'cat', tail: 'cat', mark: 'tabby',
      pal: { body: '#77747d', shade: '#63606a', eye: '#c4d36a', muzzle: '#b5b1b8', paw: '#aeaab2', tail: '#77747d', mark: '#47424d' } },
    { id: 'ragdoll', name: '布偶猫', tip: '蓝眼·奶油面罩', ear: 'cat', tail: 'bushy', mark: 'ragdoll', er: 1.05,
      pal: { body: '#6a6370', eye: '#7cc6f2', muzzle: '#f1e7d8', ear: '#4a444f', paw: '#f1e7d8', tail: '#4a444f' } },
    { id: 'persian', name: '波斯猫', tip: '蓬松·扁脸小耳', ear: 'small', tail: 'bushy', fluffy: true, flat: true, pal: { eye: '#eba15a' } },
    { id: 'maine', name: '缅因猫', tip: '耳尖簇毛·围脖', ear: 'tuft', tail: 'bushy', mane: true, mark: 'maine', muzW: 1.2,
      pal: { body: '#6b6062', shade: '#574c4f', line: '#3a3134', eye: '#e9c25a', muzzle: '#8f8385', mark: '#3f3537', paw: '#766a6c' } },
    { id: 'blue', name: '俄罗斯蓝猫', tip: '蓝灰毛·绿眼', ear: 'tall', tail: 'cat',
      pal: { body: '#5e6675', shade: '#4c5462', line: '#3a4150', eye: '#93d68c', muzzle: '#6a7281', paw: '#68707e', inner: '#c99aa6' } },
    { id: 'bengal', name: '孟加拉猫', tip: '豹纹斑点', ear: 'cat', tail: 'cat', mark: 'rosette',
      pal: { body: '#6c605c', shade: '#5a4f4b', line: '#403633', eye: '#b9d36a', muzzle: '#7d716d', paw: '#76696a', mark: '#3c3230' } },
    { id: 'sphynx', name: '无毛猫', tip: '大耳·额头皱褶', ear: 'bat', tail: 'thin', mark: 'wrinkle', noWhisker: true,
      pal: { body: '#7d6f76', shade: '#6b5e65', line: '#4a3e45', eye: '#d9e07a', muzzle: '#8a7c83', paw: '#86787f', mark: '#5f525a' } },
    { id: 'bobtail', name: '日本短尾猫', tip: '绒球短尾·三花', ear: 'cat', tail: 'pom', mark: 'calico', pal: { eye: '#f0cf6a' } },
  ];
  const DOG_BREEDS = [
    { id: 'chihuahua', name: '吉娃娃', tip: '超大立耳·大眼', ear: 'huge', tail: 'wag', bigEye: true, mark: 'chi', pal: { tan: '#ebc79f', ear: '#ebc79f', tail: '#ebc79f' } },
    { id: 'poodle', name: '贵宾犬', tip: '卷毛耳·顶髻', ear: 'curly', tail: 'pomtail', fluffy: 'curly', topknot: true,
      pal: { body: '#fcf0df', shade: '#efdcc2', muzzle: '#fff7ec' } },
    { id: 'shiba', name: '柴犬', tip: '立耳·卷尾·白眉', ear: 'prick', tail: 'curl', mark: 'shiba', et: 0.16, er: 0.96, pal: { tan: '#ecbd8c', ear: '#ecbd8c', tail: '#ecbd8c' } },
    { id: 'cavalier', name: '查理王小猎犬', tip: '长垂耳·白鼻梁', ear: 'long', tail: 'feather', mark: 'cav', er: 1.08, pal: { tan: '#d99d6c', ear: '#d99d6c' } },
    { id: 'shihtzu', name: '西施犬', tip: '长耳毛·蝴蝶结', ear: 'hair', tail: 'plume', bow: true, flat: true, pal: { tan: '#e8c8a4', ear: '#e8c8a4' } },
    { id: 'corgi', name: '柯基', tip: '大立耳·短腿', ear: 'corgi', tail: 'none', mark: 'corgi', pal: { tan: '#eaae76', ear: '#eaae76' } },
    { id: 'dachshund', name: '腊肠犬', tip: '超长身体·垂耳', ear: 'drop', tail: 'wag', long: 1.55, mark: 'dach', pal: { tan: '#d6a47c', ear: '#d6a47c' } },
    { id: 'frenchie', name: '法国斗牛犬', tip: '蝙蝠耳·扁鼻', ear: 'batdog', tail: 'stub', mark: 'frenchie', flat: true, pal: { tan: '#e6c6a5' } },
    { id: 'samoyed', name: '萨摩耶', tip: '蓬松·微笑', ear: 'smallprick', tail: 'curlfluffy', fluffy: true, smile: true },
    { id: 'dalmatian', name: '斑点狗', tip: '垂耳·黑斑点', ear: 'drop', tail: 'wag', mark: 'spots', pal: { ear: '#7d6d65' } },
  ];

  // 短名，用在图例这类窄位置
  const SHORT = { siamese: '暹罗', fold: '折耳', ash: '美短', ragdoll: '布偶', persian: '波斯', maine: '缅因', blue: '俄蓝', bengal: '孟加拉', sphynx: '无毛', bobtail: '短尾',
    chihuahua: '吉娃娃', poodle: '贵宾', shiba: '柴犬', cavalier: '查理王', shihtzu: '西施', corgi: '柯基', dachshund: '腊肠', frenchie: '法斗', samoyed: '萨摩耶', dalmatian: '斑点狗' };
  CAT_BREEDS.concat(DOG_BREEDS).forEach(b => { b.short = SHORT[b.id]; });
  CAT_BREEDS.forEach(b => { b.cat = true; });

  // ---------- 工具 ----------
  function ovAdd(c, x, y, rx, ry, rot) {
    c.save(); c.translate(x, y); if (rot) c.rotate(rot); c.scale(rx, ry);
    c.moveTo(1, 0); c.arc(0, 0, 1, 0, TAU); c.restore();
  }
  function ov(c, x, y, rx, ry, rot) { c.beginPath(); ovAdd(c, x, y, rx, ry, rot); }
  function rrAdd(c, x, y, w, h, r) {
    c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  function fs(c, fill, line, lw) {
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (line) { c.strokeStyle = line; c.lineWidth = lw; c.stroke(); }
  }
  // 云朵式描边：先粗描所有子路径，再整体填充 → 得到合并后的蓬松外轮廓
  function cloud(c, addFn, fill, line, lw) {
    c.beginPath(); addFn();
    c.strokeStyle = line; c.lineWidth = lw * 2; c.stroke();
    c.fillStyle = fill; c.fill();
  }
  function thick(c, pathFn, w, col, line, lw) {
    c.beginPath(); pathFn();
    c.strokeStyle = line; c.lineWidth = w + lw * 2; c.stroke();
    c.strokeStyle = col; c.lineWidth = w; c.stroke();
  }
  function lerp(a, b, k) { return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; }

  // ---------- 尾巴 ----------
  function drawTail(c, B, p, ex, lw, t) {
    // 猫尾慢悠悠地摆；狗尾大部分时间轻摆，偶尔一阵快摇
    const burst = Math.max(0, Math.sin(t / 1900)) ** 6;
    const col = p.tail || p.body, sw = Math.sin(t / 520) * 0.1, wag = Math.sin(t / 150) * (0.03 + 0.1 * burst);
    switch (B.tail) {
      case 'cat': case 'bushy': case 'thin': {
        const w = B.tail === 'bushy' ? 0.3 : B.tail === 'thin' ? 0.09 : 0.18;
        const A0 = [ex - 0.15, 0.72], A1 = [ex + 0.55, 0.78], A2 = [ex + 0.42 + sw, 0.02];
        thick(c, () => { c.moveTo(A0[0], A0[1]); c.quadraticCurveTo(A1[0], A1[1], A2[0], A2[1]); }, w, col, p.line, lw);
        if (B.mark === 'tabby' || B.mark === 'maine') { // 虎斑：尾巴上一圈圈环纹
          c.strokeStyle = p.mark; c.lineWidth = w * 0.3; c.lineCap = 'butt'; c.beginPath();
          for (const k of [0.5, 0.68, 0.86]) {
            const u = 1 - k, x = u * u * A0[0] + 2 * u * k * A1[0] + k * k * A2[0], y = u * u * A0[1] + 2 * u * k * A1[1] + k * k * A2[1];
            const tx = 2 * u * (A1[0] - A0[0]) + 2 * k * (A2[0] - A1[0]), ty = 2 * u * (A1[1] - A0[1]) + 2 * k * (A2[1] - A1[1]), n = Math.hypot(tx, ty) || 1;
            c.moveTo(x - ty / n * w / 2, y + tx / n * w / 2); c.lineTo(x + ty / n * w / 2, y - tx / n * w / 2);
          }
          c.stroke(); c.lineCap = 'round';
        }
        if (B.tail === 'bushy') { // 蓬松的大尾巴：尾尖几道毛
          c.strokeStyle = p.line; c.lineWidth = lw * 0.6; c.globalAlpha *= 0.55; c.beginPath();
          for (const d of [-0.08, 0, 0.08]) { c.moveTo(A2[0] + d - 0.03, A2[1] + 0.16); c.lineTo(A2[0] + d, A2[1] + 0.02); }
          c.stroke(); c.globalAlpha /= 0.55;
        }
        break;
      }
      case 'pom':
        cloud(c, () => { for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; c.moveTo(ex + 0.05 + Math.cos(a) * 0.12 + 0.1, 0.4 + Math.sin(a) * 0.12); c.arc(ex + 0.05 + Math.cos(a) * 0.12, 0.4 + Math.sin(a) * 0.12, 0.1, 0, TAU); } }, col, p.line, lw);
        break;
      case 'feather': // 查理王：带长饰毛的尾巴
        thick(c, () => { c.moveTo(ex - 0.12, 0.45); c.quadraticCurveTo(ex + 0.32, 0.42, ex + 0.32 + wag, -0.04); }, 0.15, col, p.line, lw);
        cloud(c, () => { for (const [dx, dy, r] of [[0.3, 0.02, 0.1], [0.22, 0.16, 0.1], [0.12, 0.3, 0.09]]) { c.moveTo(ex + dx + wag * (0.3 - dy) * 3 + r, dy); c.arc(ex + dx + wag * (0.3 - dy) * 3, dy, r, 0, TAU); } }, p.tan, p.line, lw / 2);
        break;
      case 'wag': case 'pomtail':
        thick(c, () => { c.moveTo(ex - 0.12, 0.45); c.quadraticCurveTo(ex + 0.3, 0.42, ex + 0.3 + wag, -0.02); }, B.tail === 'pomtail' ? 0.09 : 0.15, col, p.line, lw);
        if (B.tail === 'pomtail') { ov(c, ex + 0.3 + wag, -0.06, 0.14, 0.14); fs(c, p.body, p.line, lw); }
        break;
      case 'plume':
        thick(c, () => { c.moveTo(ex - 0.2, 0.3); c.quadraticCurveTo(ex + 0.4 + wag, 0.15, ex + 0.08, -0.18); }, 0.26, p.tan, p.line, lw);
        break;
      case 'curl':
        c.beginPath(); c.arc(ex - 0.14, 0.06, 0.17, 0, TAU);
        c.strokeStyle = p.line; c.lineWidth = 0.14 + lw * 2; c.stroke(); c.strokeStyle = col; c.lineWidth = 0.14; c.stroke();
        c.strokeStyle = p.muzzle; c.lineWidth = 0.05; c.beginPath(); c.arc(ex - 0.14, 0.06, 0.15, 0.2 * PI, 1.5 * PI); c.stroke(); // 卷尾里侧是白的
        break;
      case 'curlfluffy':
        cloud(c, () => { for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, x = ex - 0.12 + Math.cos(a) * 0.17, y = 0.04 + Math.sin(a) * 0.15; c.moveTo(x + 0.12, y); c.arc(x, y, 0.12, 0, TAU); } }, col, p.line, lw);
        break;
      case 'stub':
        ov(c, ex + 0.02, 0.45, 0.08, 0.08); fs(c, col, p.line, lw);
        break;
      // 'none'：柯基没有尾巴
    }
  }

  // ---------- 身体（随连子数延展的胖胖长条） ----------
  function drawBody(c, B, p, x1, x2, lw) {
    const y1 = 0.05, y2 = 0.98, h = y2 - y1, r = h / 2;
    const g = c.createLinearGradient(0, y1, 0, y2); g.addColorStop(0, p.body); g.addColorStop(1, p.shade);
    if (B.fluffy) {
      const br = B.fluffy === 'curly' ? 0.11 : 0.15, n = Math.max(3, Math.round((x2 - x1) / (br * 1.6)));
      cloud(c, () => {
        rrAdd(c, x1, y1, x2 - x1, h, r);
        for (let i = 0; i <= n; i++) { const x = x1 + r * 0.7 + (x2 - x1 - r * 1.4) * i / n; c.moveTo(x + br, y1 + 0.03); c.arc(x, y1 + 0.03, br, 0, TAU); }
        for (const yy of [0.3, 0.62]) { c.moveTo(x2 - 0.02 + br, yy); c.arc(x2 - 0.02, yy, br, 0, TAU); }
      }, g, p.line, lw);
    } else { c.beginPath(); rrAdd(c, x1, y1, x2 - x1, h, r); fs(c, g, p.line, lw); }

    c.save(); c.beginPath(); rrAdd(c, x1, y1, x2 - x1, h, r); c.clip();
    const len = x2 - x1;
    switch (B.mark) {
      case 'tabby': case 'maine': // 背上一道道往下弯的虎斑
        c.strokeStyle = p.mark; c.lineWidth = 0.085; c.beginPath();
        for (let x = x1 + 0.78; x < x2 - 0.08; x += 0.26) { c.moveTo(x, y1 - 0.02); c.quadraticCurveTo(x + 0.03, y1 + 0.2, x - 0.1, y1 + 0.4); }
        c.stroke();
        break;
      case 'ragdoll': ov(c, x1 + 1.02, 0.88, 0.4, 0.3); fs(c, p.muzzle); break; // 奶油色的胸口
      case 'siamese': { // 越往后颜色越深
        const sg = c.createLinearGradient(x2 - 0.7, 0, x2, 0); sg.addColorStop(0, 'rgba(74,66,74,0)'); sg.addColorStop(1, 'rgba(74,66,74,0.55)');
        c.fillStyle = sg; c.fillRect(x2 - 0.7, y1, 0.7, h); break;
      }
      case 'cav': // 栗色的大块斑
        if (len > 1.2) { ov(c, x1 + len * 0.62, y1 + 0.12, 0.3, 0.3); fs(c, p.tan); ov(c, x2 - 0.12, 0.55, 0.3, 0.34); fs(c, p.tan); }
        break;
      case 'rosette': {
        let i = 0;
        for (let x = x1 + 0.7; x < x2 - 0.05; x += 0.24, i++) {
          ov(c, x, 0.28 + (i % 2) * 0.26, 0.075, 0.06); fs(c, p.mark, '#9a8470', 0.03);
        }
        break;
      }
      case 'calico':
        ov(c, x2 - 0.2, 0.28, 0.26, 0.22); fs(c, p.tan); ov(c, x2 - 0.55, 0.2, 0.14, 0.12); fs(c, '#d9a46f');
        break;
      case 'spots': {
        let i = 0;
        for (let x = x1 + 0.7; x < x2; x += 0.22, i++) { ov(c, x, 0.22 + ((i * 37) % 3) * 0.17, 0.055, 0.05); fs(c, p.mark); }
        break;
      }
      case 'shiba': case 'corgi': case 'dach':
        if (len > 1.2) { ov(c, (x1 + x2) / 2 + 0.3, y1 - 0.02, len / 2, 0.34); fs(c, p.tan); }
        break;
    }
    if (B.fluffy) { // 蓬松的毛：几道小弧线
      c.strokeStyle = p.shade; c.lineWidth = 0.035; c.beginPath();
      for (let x = x1 + 0.9; x < x2 - 0.1; x += 0.3) { c.moveTo(x - 0.07, 0.42); c.quadraticCurveTo(x, 0.5, x + 0.07, 0.42); c.moveTo(x + 0.08, 0.68); c.quadraticCurveTo(x + 0.15, 0.76, x + 0.22, 0.68); }
      c.stroke();
    }
    // 背上一道柔光、肚皮浅一点，身体更圆润
    ov(c, (x1 + x2) / 2 + 0.2, y1 + 0.1, Math.max(0.2, len / 2 - 0.3), 0.09); fs(c, B.cat ? 'rgba(255,255,255,0.09)' : 'rgba(255,255,255,0.5)');
    ov(c, (x1 + x2) / 2, 1.0, len * 0.4, 0.2); fs(c, B.cat ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.55)');
    c.restore();
  }
  // 小爪子：椭圆 + 两道脚趾缝
  function pawAt(c, p, x, y, rx, ry, lw) {
    ov(c, x, y, rx, ry); fs(c, p.paw, p.line, lw * 0.9);
    c.strokeStyle = p.line; c.lineWidth = lw * 0.55; c.globalAlpha *= 0.6; c.beginPath();
    for (const d of [-0.33, 0.33]) { c.moveTo(x + d * rx, y + ry * 0.15); c.lineTo(x + d * rx, y + ry * 0.85); }
    c.stroke(); c.globalAlpha /= 0.6;
  }
  // 项圈 + 小铃铛（猫粉色，狗蓝色）：给深色的猫、浅色的狗都添一点亮色
  function collar(c, B, p, lw, cat) {
    const fluffy = B.fluffy || B.mane, by = fluffy ? 0.8 : 0.71;
    if (!fluffy) thick(c, () => {
      c.save(); c.translate(0, -0.08); c.scale(0.92 * (B.headW || 1) - 0.07, 0.73);
      c.moveTo(Math.cos(0.3 * PI), Math.sin(0.3 * PI)); c.arc(0, 0, 1, 0.3 * PI, 0.7 * PI); c.restore();
    }, 0.085, cat ? '#f590a4' : '#79b9ea', cat ? '#b85c74' : '#4c86b6', lw * 0.6);
    ov(c, 0, by, 0.105, 0.105); fs(c, '#ffd65e', '#b5852c', lw * 0.75);
    c.strokeStyle = '#b5852c'; c.lineWidth = lw * 0.6; c.beginPath(); c.moveTo(-0.06, by + 0.02); c.lineTo(0.06, by + 0.02); c.moveTo(0, by + 0.02); c.lineTo(0, by + 0.08); c.stroke();
    ov(c, -0.035, by - 0.045, 0.03, 0.022); fs(c, 'rgba(255,255,255,0.85)');
  }
  function star4(c, x, y, s) {
    c.beginPath(); c.moveTo(x, y - s); c.quadraticCurveTo(x, y, x + s, y); c.quadraticCurveTo(x, y, x, y + s);
    c.quadraticCurveTo(x, y, x - s, y); c.quadraticCurveTo(x, y, x, y - s); c.fill();
  }

  // ---------- 立耳（画在头后） ----------
  const UP = {
    cat: [[0.88, -0.32], [0.72, -1.1], [0.2, -0.78]],
    tall: [[0.8, -0.42], [0.62, -1.3], [0.2, -0.8]],
    tuft: [[0.92, -0.3], [0.78, -1.2], [0.2, -0.78]],
    small: [[0.9, -0.42], [0.8, -1.12], [0.36, -0.8]],
    bat: [[1.0, -0.2], [0.98, -1.2], [0.22, -0.74]],
    prick: [[0.88, -0.3], [0.66, -1.05], [0.22, -0.78]],
    smallprick: [[0.86, -0.4], [0.66, -1.16], [0.26, -0.8]],
    huge: [[1.08, -0.16], [1.14, -1.2], [0.28, -0.72]],
    corgi: [[0.95, -0.26], [0.84, -1.26], [0.22, -0.76]],
  };
  function earsBack(c, B, p, lw) {
    const fill = p.ear || p.body;
    if (B.ear === 'batdog') {
      for (const s of [-1, 1]) {
        ov(c, s * 0.56, -0.84, 0.27, 0.42, s * 0.3); fs(c, fill, p.line, lw);
        ov(c, s * 0.56, -0.8, 0.15, 0.27, s * 0.3); fs(c, p.inner);
      }
      return;
    }
    const pts = UP[B.ear]; if (!pts) return;
    for (const s of [-1, 1]) {
      const o = [s * pts[0][0], pts[0][1]], t = [s * pts[1][0], pts[1][1]], i = [s * pts[2][0], pts[2][1]];
      const a = lerp(o, t, 0.78), b = lerp(t, i, 0.22);
      c.beginPath(); c.moveTo(o[0], o[1]); c.lineTo(a[0], a[1]); c.quadraticCurveTo(t[0], t[1], b[0], b[1]); c.lineTo(i[0], i[1]); c.closePath();
      fs(c, fill, p.line, lw);
      const cx = (o[0] + t[0] + i[0]) / 3, cy = (o[1] + t[1] + i[1]) / 3 + 0.06;
      const sc = (q) => [cx + (q[0] - cx) * 0.55, cy + (q[1] - cy) * 0.55];
      const o2 = sc(o), t2 = sc(t), i2 = sc(i);
      c.beginPath(); c.moveTo(o2[0], o2[1]); c.lineTo(t2[0], t2[1]); c.lineTo(i2[0], i2[1]); c.closePath(); fs(c, p.inner);
      // 耳朵里的两撮绒毛
      c.strokeStyle = 'rgba(255,255,255,0.45)'; c.lineWidth = lw * 0.7; c.beginPath();
      for (const k of [0.3, 0.62]) { const f = lerp(o2, i2, k), g2 = lerp(f, t2, 0.5); c.moveTo(f[0], f[1]); c.lineTo(g2[0], g2[1]); }
      c.stroke();
      if (B.ear === 'tuft') {
        c.strokeStyle = p.line; c.lineWidth = lw * 1.1; c.beginPath();
        c.lineWidth = lw * 1.4;
        c.moveTo(t[0] - s * 0.02, t[1] - 0.02); c.quadraticCurveTo(t[0] + s * 0.03, t[1] - 0.16, t[0] - s * 0.06, t[1] - 0.27); c.stroke();
        c.strokeStyle = 'rgba(244,232,212,0.75)'; c.lineWidth = lw * 0.7; c.beginPath(); // 耳朵里长长的饰毛
        for (const k of [0.25, 0.5]) { const f = lerp(i2, o2, k); c.moveTo(f[0], f[1]); c.lineTo(f[0] + s * 0.14, f[1] - 0.2); }
        c.stroke();
      }
    }
  }

  // ---------- 头 ----------
  function headPath(c, B) { ovAdd(c, 0, -0.08, 0.92 * (B.headW || 1), 0.8); }
  function drawHead(c, B, p, lw) {
    const g = c.createRadialGradient(-0.3, -0.42, 0.08, 0, -0.08, 0.98);
    g.addColorStop(0, p.body); g.addColorStop(1, p.shade);
    if (B.fluffy || B.mane) {
      const n = B.fluffy === 'curly' ? 16 : 13, br = B.fluffy === 'curly' ? 0.13 : 0.17;
      cloud(c, () => {
        headPath(c, B);
        for (let k = 0; k < n; k++) {
          const a = k / n * TAU;
          if (B.mane && !B.fluffy && (a < 0.15 * PI || a > 0.85 * PI)) continue; // 缅因：只有下半圈围脖
          const x = Math.cos(a) * 0.86, y = -0.08 + Math.sin(a) * 0.74;
          c.moveTo(x + br, y); c.arc(x, y, br, 0, TAU);
        }
      }, g, p.line, lw);
    } else if (B.cat && !B.noWhisker && !B.sleek) {
      // 猫：两颊各一撮翘起来的绒毛
      const w = B.headW || 1;
      cloud(c, () => {
        headPath(c, B);
        for (const s of [-1, 1]) { c.moveTo(s * 0.8 * w, 0.04); c.quadraticCurveTo(s * 0.95 * w, 0.1, s * 1.01 * w, 0.2); c.lineTo(s * 0.88 * w, 0.24); c.quadraticCurveTo(s * 0.92 * w, 0.32, s * 0.92 * w, 0.4); c.lineTo(s * 0.64 * w, 0.46); c.closePath(); }
      }, g, p.line, lw / 2);
    } else { c.beginPath(); headPath(c, B); fs(c, g, p.line, lw); }

    c.save(); c.beginPath(); headPath(c, B); c.clip(); headMarks(c, B, p);
    if (B.fluffy) { // 蓬松的毛
      c.strokeStyle = p.shade; c.lineWidth = 0.035; c.beginPath();
      for (const [x, y] of [[-0.52, -0.5], [0.5, -0.52], [0, -0.68], [-0.7, 0.34], [0.7, 0.34]]) { c.moveTo(x - 0.07, y); c.quadraticCurveTo(x, y + 0.08, x + 0.07, y); }
      c.stroke();
    }
    // 果冻一样的高光：一块柔光 + 一个小亮点
    const hl = B.cat ? 0.15 : 0.3;
    ov(c, -0.32, -0.54, 0.36, 0.15, -0.38); fs(c, 'rgba(255,255,255,' + hl + ')');
    ov(c, -0.66, -0.28, 0.06, 0.04, -1.0); fs(c, 'rgba(255,255,255,' + hl * 1.4 + ')');
    c.restore();
  }

  // 头上的花纹（暹罗面罩、虎斑 M、斑点……），坐标以头心 (0,-0.08) 为准
  function headMarks(c, B, p) {
    switch (B.mark) {
      case 'siamese': { // 脸中间一团深色，往外慢慢变浅
        const mg = c.createRadialGradient(0, 0.1, 0.12, 0, 0.1, 0.66); mg.addColorStop(0, p.muzzle); mg.addColorStop(0.5, p.muzzle); mg.addColorStop(1, 'rgba(74,66,74,0)');
        c.fillStyle = mg; c.fillRect(-1, -0.7, 2, 1.5); break;
      }
      case 'ragdoll':
        ov(c, 0, -0.62, 1.0, 0.5); fs(c, p.ear); // 上半张脸是深色面罩，中间一个奶油色的倒 V
        c.beginPath(); c.moveTo(0, -0.3); c.bezierCurveTo(0.22, -0.2, 0.5, 0.0, 0.8, 0.5); c.lineTo(-0.8, 0.5); c.bezierCurveTo(-0.5, 0.0, -0.22, -0.2, 0, -0.3); fs(c, p.muzzle);
        break;
      case 'tabby': case 'maine':
        c.strokeStyle = p.mark; c.lineWidth = 0.065; c.beginPath();
        c.moveTo(-0.24, -0.44); c.lineTo(-0.13, -0.6); c.lineTo(0, -0.47); c.lineTo(0.13, -0.6); c.lineTo(0.24, -0.44);
        c.moveTo(0, -0.86); c.lineTo(0, -0.68); // 头顶一道
        for (const s of [-1, 1]) {
          c.moveTo(s * 0.22, -0.84); c.lineTo(s * 0.2, -0.7);
          c.moveTo(s * 0.56, -0.12); c.quadraticCurveTo(s * 0.72, -0.2, s * 0.9, -0.2); // 眼角拖出来的一道
          c.moveTo(s * 0.72, 0.02); c.lineTo(s * 0.94, 0.0); c.moveTo(s * 0.7, 0.34); c.lineTo(s * 0.9, 0.4);
        }
        c.stroke();
        break;
      case 'rosette':
        [[-0.2, -0.55], [0.12, -0.6], [0.42, -0.45], [-0.5, -0.4]].forEach(([x, y]) => { ov(c, x, y, 0.06, 0.05); fs(c, p.mark); });
        break;
      case 'wrinkle':
        c.strokeStyle = p.mark; c.lineWidth = 0.04;
        for (const y of [-0.62, -0.52, -0.42]) { c.beginPath(); c.moveTo(-0.18, y); c.quadraticCurveTo(0, y - 0.05, 0.18, y); c.stroke(); }
        break;
      case 'calico': ov(c, 0.52, -0.52, 0.36, 0.3); fs(c, p.tan); ov(c, -0.55, -0.5, 0.2, 0.18); fs(c, '#d9a46f'); break;
      case 'shiba':
        ov(c, 0, -0.62, 1.05, 0.5); fs(c, p.tan);
        c.beginPath(); c.moveTo(-0.26, -0.3); c.quadraticCurveTo(0, -0.1, 0, 0.04); c.quadraticCurveTo(0, -0.1, 0.26, -0.3); c.closePath(); fs(c, p.tan); // 鼻梁上一道
        for (const s of [-1, 1]) { ov(c, s * 0.34, -0.33, 0.085, 0.06, s * 0.25); fs(c, p.muzzle); } // 白眉
        break;
      case 'cav':
        for (const s of [-1, 1]) { ov(c, s * 0.5, -0.24, 0.36, 0.42); fs(c, p.tan); }
        ov(c, 0, -0.62, 0.09, 0.07); fs(c, p.tan); // 额头正中的“拇指印”
        break;
      case 'corgi': for (const s of [-1, 1]) { ov(c, s * 0.62, -0.38, 0.48, 0.5); fs(c, p.tan); } break;
      case 'dach': ov(c, 0, -0.66, 1.0, 0.42); fs(c, p.tan); break;
      case 'chi': // 浅黄的头顶和眼周，中间留一道白
        ov(c, 0, -0.78, 0.7, 0.26); fs(c, p.tan);
        for (const s of [-1, 1]) { ov(c, s * 0.52, -0.38, 0.36, 0.4); fs(c, p.tan); }
        break;
      case 'frenchie': ov(c, 0.4, -0.16, 0.3, 0.3); fs(c, p.tan); break;
      case 'spots':
        [[-0.5, -0.45, 0.07], [0.3, -0.6, 0.06], [0.62, -0.12, 0.05]].forEach(([x, y, r]) => { ov(c, x, y, r, r * 0.9); fs(c, p.mark); });
        break;
    }
  }

  // ---------- 垂耳 / 头顶装饰（画在头前） ----------
  function earsFront(c, B, p, lw) {
    const fill = p.ear || p.body;
    for (const s of [-1, 1]) {
      switch (B.ear) {
        case 'drop': ov(c, s * 0.86, -0.1, 0.24, 0.46, -s * 0.3); fs(c, fill, p.line, lw); break;
        case 'long':
          ov(c, s * 0.9, 0.06, 0.27, 0.62, -s * 0.14); fs(c, fill, p.line, lw);
          c.strokeStyle = p.line; c.lineWidth = lw * 0.6; c.beginPath();
          for (const d of [-0.1, 0.02, 0.13]) { c.moveTo(s * (0.86 + d), 0.0); c.quadraticCurveTo(s * (0.96 + d), 0.25, s * (0.86 + d), 0.36); c.quadraticCurveTo(s * (0.8 + d), 0.46, s * (0.9 + d), 0.58); } // 波浪卷的耳毛
          c.stroke();
          break;
        case 'hair':
          ov(c, s * 0.86, 0.1, 0.26, 0.64, -s * 0.1); fs(c, fill, p.line, lw);
          c.strokeStyle = p.line; c.lineWidth = lw * 0.55; c.beginPath();
          for (const d of [-0.08, 0.06]) { c.moveTo(s * (0.86 + d), -0.25); c.quadraticCurveTo(s * (0.94 + d), 0.2, s * (0.84 + d), 0.6); }
          c.stroke();
          break;
        case 'curly':
          cloud(c, () => { [[0.86, -0.26, 0.19], [0.95, 0.02, 0.19], [0.88, 0.3, 0.18]].forEach(([x, y, r]) => { c.moveTo(s * x + r, y); c.arc(s * x, y, r, 0, TAU); }); }, fill, p.line, lw);
          break;
        case 'fold':
          c.beginPath(); c.moveTo(s * 0.18, -0.74); c.quadraticCurveTo(s * 0.42, -1.04, s * 0.82, -0.52); c.quadraticCurveTo(s * 0.52, -0.62, s * 0.18, -0.74); c.closePath();
          fs(c, p.body, p.line, lw);
          c.strokeStyle = p.line; c.lineWidth = lw * 0.6; c.beginPath(); // 折痕
          c.moveTo(s * 0.3, -0.76); c.quadraticCurveTo(s * 0.5, -0.86, s * 0.7, -0.62); c.stroke();
          c.fillStyle = p.inner; c.beginPath(); c.moveTo(s * 0.5, -0.66); c.quadraticCurveTo(s * 0.62, -0.62, s * 0.7, -0.57); c.quadraticCurveTo(s * 0.58, -0.6, s * 0.5, -0.66); c.fill();
          break;
      }
    }
    if (B.topknot) cloud(c, () => { [[0, -0.9, 0.2], [-0.2, -0.8, 0.15], [0.2, -0.8, 0.15]].forEach(([x, y, r]) => { c.moveTo(x + r, y); c.arc(x, y, r, 0, TAU); }); }, p.body, p.line, lw);
    if (B.bow) {
      ov(c, 0, -0.84, 0.15, 0.17); fs(c, p.tan, p.line, lw);
      c.beginPath(); c.moveTo(0, -0.98); c.lineTo(-0.2, -1.1); c.lineTo(-0.2, -0.88); c.closePath(); c.moveTo(0, -0.98); c.lineTo(0.2, -1.1); c.lineTo(0.2, -0.88); c.closePath();
      fs(c, '#f2a3b5', '#c97a8c', lw * 0.7);
      ov(c, 0, -0.98, 0.05, 0.05); fs(c, '#e88aa0');
    }
  }

  // ---------- 五官（表情随连子数变化） ----------
  function face(c, B, p, tier, lw, cat, flat, blink) {
    const ex = 0.36, ey = -0.05, ln = p.feat, er = B.er || 1, et = B.et || 0, eh = B.eh || 1.08, mw = B.muzW || 1;
    // 腮红：连得越长越红
    c.fillStyle = 'rgba(255,135,158,' + (0.36 + 0.05 * tier) + ')';
    for (const s of [-1, 1]) { ov(c, s * 0.63, 0.18, 0.17, 0.1); c.fill(); }

    // 嘴套
    if (flat) { /* 扁平画法：脸直接画在身体上，不要嘴套 */ }
    else if (cat) { if (B.mark !== 'siamese' && B.mark !== 'ragdoll') { ov(c, 0, 0.19, 0.3 * mw, 0.17 * (1 + (mw - 1) / 2)); fs(c, p.muzzle); } }
    else if (B.flat) { ov(c, 0, 0.2, 0.37, 0.21); fs(c, p.muzzle, 'rgba(163,144,125,0.6)', lw * 0.7); }
    else { ov(c, 0, 0.22, 0.33, 0.22); fs(c, p.muzzle, 'rgba(163,144,125,0.6)', lw * 0.7); }

    // 眼睛：又大又亮（1 子打盹、5 子笑眯眯，其余是水汪汪的大眼睛）
    for (const s of [-1, 1]) {
      const X = s * ex;
      if (tier === 1 || (blink && tier < 5)) { c.strokeStyle = ln; c.lineWidth = lw * 1.5; c.beginPath(); c.arc(X, ey - 0.05, 0.13, 0.15 * PI, 0.85 * PI); c.stroke(); }
      else if (tier === 5) { c.strokeStyle = ln; c.lineWidth = lw * 1.6; c.beginPath(); c.arc(X, ey + 0.09, 0.14, 1.15 * PI, 1.85 * PI); c.stroke(); }
      else {
        const e = (0.148 + (tier - 2) * 0.012 + (B.bigEye ? 0.022 : 0)) * er;
        ov(c, X, ey, e, e * eh, -s * et);
        if (cat) { fs(c, p.eye, '#2a2530', lw * 0.9); ov(c, X, ey + e * 0.05, e * 0.52, e * 0.69 * eh, -s * et); fs(c, '#2a2530'); }
        else { fs(c, p.eye); ov(c, X, ey + e * 0.5, e * 0.62, e * 0.34); fs(c, 'rgba(255,255,255,0.17)'); }
        c.fillStyle = '#fff'; c.beginPath(); c.arc(X - e * 0.3, ey - e * 0.38, e * (tier >= 4 ? 0.4 : 0.34), 0, TAU); c.fill();
        c.beginPath(); c.arc(X + e * 0.36, ey + e * 0.42, e * 0.17, 0, TAU); c.fill();
        if (tier >= 4) { c.beginPath(); c.arc(X + e * 0.34, ey - e * 0.5, e * 0.11, 0, TAU); c.fill(); }
      }
    }

    // 鼻子 & 嘴
    const open = tier === 5 || (B.smile && tier >= 3);
    if (cat) {
      c.beginPath(); c.moveTo(-0.085, 0.07); c.lineTo(0.085, 0.07); c.quadraticCurveTo(0.025, 0.16, 0, 0.16); c.quadraticCurveTo(-0.025, 0.16, -0.085, 0.07); fs(c, p.nose);
      ov(c, -0.03, 0.09, 0.025, 0.014); fs(c, 'rgba(255,255,255,0.55)');
      if (!B.noWhisker) {
        c.strokeStyle = 'rgba(244,232,212,0.6)'; c.lineWidth = lw * 0.6; c.beginPath();
        for (const s of [-1, 1]) for (const k of [-0.02, 0.09]) { c.moveTo(s * 0.64, 0.14 + k); c.lineTo(s * 1.02, 0.08 + k * 1.7); }
        c.stroke();
      }
    } else {
      const ny = B.flat ? 0.09 : 0.11;
      ov(c, 0, ny, 0.125, 0.085); fs(c, p.nose);
      c.fillStyle = 'rgba(255,255,255,0.7)'; c.beginPath(); c.arc(-0.04, ny - 0.03, 0.028, 0, TAU); c.fill();
      if (B.smile) { c.strokeStyle = p.feat; c.lineWidth = lw * 0.8; c.beginPath(); for (const s of [-1, 1]) { c.moveTo(s * 0.12, 0.23); c.quadraticCurveTo(s * 0.22, 0.25, s * 0.26, 0.17); } c.stroke(); } // 萨摩耶翘起来的嘴角
      if (B.mark === 'frenchie') { c.strokeStyle = p.shade; c.lineWidth = lw * 0.7; c.beginPath(); c.arc(0, ny + 0.02, 0.19, 1.2 * PI, 1.8 * PI); c.stroke(); }
      if (!flat) { c.fillStyle = 'rgba(92,74,64,0.3)'; for (const s of [-1, 1]) { ov(c, s * 0.2, 0.2, 0.018, 0.018); c.fill(); ov(c, s * 0.24, 0.27, 0.018, 0.018); c.fill(); } } // 胡须点
    }
    const my = cat ? 0.16 : 0.19;
    if (open) {
      c.beginPath(); c.arc(0, my + 0.02, 0.12, 0, PI); c.closePath(); fs(c, '#e5788a', cat ? null : p.feat, lw * 0.6);
      ov(c, 0, my + 0.1, 0.06, 0.038); fs(c, '#f7a9b6');
    } else if (tier >= 2) {
      if (!cat && tier === 4) { ov(c, 0, my + 0.085, 0.05, 0.065); fs(c, '#f39aac', '#d9788c', lw * 0.45); } // 狗：吐一点小舌头
      c.strokeStyle = ln; c.lineWidth = lw * 0.9;
      c.beginPath(); c.arc(-0.07, my, 0.07, 0.1, PI - 0.1); c.stroke();
      c.beginPath(); c.arc(0.07, my, 0.07, 0.1, PI - 0.1); c.stroke();
    }
  }

  // ---------- 棋盘上的扁平画法：耳朵并进身体轮廓，脸直接画在身体上 ----------
  // 竖耳轮廓（世界坐标），只往当前路径里加子路径，由调用方和身体一起统一描边、填色
  // (x,y) 是身体圆心，身体圆半径约 0.9R
  function addEarPath(c, x, y, R, kind, bi) {
    const B = breedOf(kind, bi);
    const X = (q) => x + q * R, Y = (q) => y + (q + 0.08) * R;
    if (B.ear === 'batdog') { for (const s of [-1, 1]) ovAdd(c, X(s * 0.56), Y(-0.84), 0.27 * R, 0.42 * R, s * 0.3); return; }
    // 折耳：轮廓上只鼓出两个低矮的小圆包，折下来的耳尖由 earsFront 画在上面
    const pts = B.ear === 'fold' ? [[0.92, -0.34], [0.7, -1.0], [0.22, -0.74]] : UP[B.ear]; if (!pts) return;
    for (const s of [-1, 1]) {
      const o = [X(s * pts[0][0]), Y(pts[0][1])], t = [X(s * pts[1][0]), Y(pts[1][1])], i = [X(s * pts[2][0]), Y(pts[2][1])];
      const a = lerp(o, t, 0.78), b = lerp(t, i, 0.22);
      c.moveTo(o[0], o[1]); c.lineTo(a[0], a[1]); c.quadraticCurveTo(t[0], t[1], b[0], b[1]); c.lineTo(i[0], i[1]); c.closePath();
    }
  }
  // 内耳 + 花纹 + 垂耳/顶髻 + 简单表情
  function drawFlat(c, x, y, R, kind, bi, tier, o) {
    o = o || {};
    const B = breedOf(kind, bi), cat = kind === CAT, p = Object.assign({}, BASE[kind], B.pal || {});
    const lw = Math.max(0.07, 1 / R);
    c.save(); c.translate(x, y);
    if (o.alpha != null) c.globalAlpha *= o.alpha;
    c.scale(R * (o.sx || 1), R * (o.sy || 1)); c.translate(0, 0.08);
    c.lineJoin = 'round'; c.lineCap = 'round';
    const inner = p.ear || p.inner;
    if (B.ear === 'batdog') for (const s of [-1, 1]) { ov(c, s * 0.56, -0.8, 0.14, 0.26, s * 0.3); fs(c, inner); }
    const pts = UP[B.ear];
    if (pts) for (const s of [-1, 1]) {
      const q0 = [s * pts[0][0], pts[0][1]], q1 = [s * pts[1][0], pts[1][1]], q2 = [s * pts[2][0], pts[2][1]];
      const cx = (q0[0] + q1[0] + q2[0]) / 3, cy = (q0[1] + q1[1] + q2[1]) / 3 - 0.02;
      const sc = (q) => [cx + (q[0] - cx) * 0.5, cy + (q[1] - cy) * 0.5];
      const a = sc(q0), b = sc(q1), d = sc(q2);
      c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.lineTo(d[0], d[1]); c.closePath(); fs(c, inner);
      if (B.ear === 'tuft') {
        c.strokeStyle = p.line; c.lineWidth = lw * 1.1; c.beginPath();
        c.moveTo(q1[0] - s * 0.02, q1[1] - 0.02); c.quadraticCurveTo(q1[0] + s * 0.02, q1[1] - 0.12, q1[0] - s * 0.04, q1[1] - 0.18); c.stroke();
      }
    }
    c.save(); c.beginPath(); c.arc(0, -0.08, 0.9, 0, TAU); c.clip(); headMarks(c, B, p); c.restore();
    earsFront(c, B, p, lw);
    face(c, B, p, tier, lw, cat, true);
    c.restore();
  }

  // ---------- 结算动画 ----------
  function smallHeart(c, x, y, s) {
    c.beginPath(); c.moveTo(x, y + 0.6 * s);
    c.bezierCurveTo(x + 1.1 * s, y - 0.1 * s, x + 0.5 * s, y - 0.9 * s, x, y - 0.35 * s);
    c.bezierCurveTo(x - 0.5 * s, y - 0.9 * s, x - 1.1 * s, y - 0.1 * s, x, y + 0.6 * s); c.fill();
  }
  function catNose(c, p) {
    c.beginPath(); c.moveTo(-0.075, 0.07); c.lineTo(0.075, 0.07); c.quadraticCurveTo(0.02, 0.15, 0, 0.15); c.quadraticCurveTo(-0.02, 0.15, -0.075, 0.07); fs(c, p.nose);
  }
  // 猫：坐着眯眼舔爪子，头一点一点地往爪子上凑，旁边冒小爱心
  function drawCatLick(c, x, y, R, bi, t) {
    const B = breedOf(CAT, bi), p = Object.assign({}, BASE[CAT], B.pal || {}), lw = Math.max(0.075, 1.1 / R);
    const ph = (t % 1000) / 1000, lick = Math.max(0, Math.sin(ph * TAU)); // 0~1：舔的那一下
    c.save(); c.translate(x, y); c.scale(R, R); c.lineJoin = 'round'; c.lineCap = 'round';
    c.fillStyle = 'rgba(110,70,30,0.16)'; ov(c, 0.25, 1.0, 1.15, 0.15); c.fill();
    drawTail(c, B, p, 0.95, lw, t);
    drawBody(c, B, p, -0.55, 0.95, lw);
    pawAt(c, p, -0.3, 0.94, 0.17, 0.11, lw);
    // 头朝举起的爪子低一点
    c.save(); c.translate(0, 0.35); c.rotate(0.08 + 0.08 * lick); c.translate(0, -0.35);
    earsBack(c, B, p, lw); drawHead(c, B, p, lw); collar(c, B, p, lw, true); earsFront(c, B, p, lw);
    face(c, B, p, 1, lw, true, false, false); // 1 = 眯眼
    catNose(c, p);
    if (lick > 0.25) { ov(c, 0.08, 0.22 + 0.05 * lick, 0.06, 0.03 + 0.05 * lick); fs(c, '#f39aac'); }
    c.restore();
    // 举起的前爪，跟着舔的节奏上下
    const px = 0.3, py = 0.46 - 0.1 * lick;
    thick(c, () => { c.moveTo(0.16, 0.86); c.quadraticCurveTo(0.44, 0.72, px, py); }, 0.24, p.paw, p.line, lw);
    ov(c, px, py, 0.18, 0.15, -0.3); fs(c, p.paw, p.line, lw);
    c.fillStyle = p.inner; ov(c, px, py + 0.03, 0.07, 0.05); c.fill();
    [[-0.09, -0.06], [0, -0.09], [0.09, -0.06]].forEach(([dx, dy]) => { ov(c, px + dx, py + dy, 0.03, 0.03); c.fill(); });
    for (let k = 0; k < 3; k++) {
      const f = (t / 1700 + k / 3) % 1;
      c.globalAlpha = 1 - f; c.fillStyle = '#ff8fa3';
      smallHeart(c, 0.78 + 0.12 * Math.sin(f * 6 + k * 2), -0.6 - f * 0.8, 0.13 * (1 - f * 0.3));
    }
    c.restore();
  }
  // 狗：四脚朝天睡大觉，肚子一起一伏、小腿蹬一蹬，舌头吐一点，头上飘 z
  function drawDogSleep(c, x, y, R, bi, t) {
    const B = breedOf(DOG, bi), p = Object.assign({}, BASE[DOG], B.pal || {}), lw = Math.max(0.075, 1.1 / R);
    const br = 1 + 0.05 * Math.sin(t / 650);
    c.save(); c.translate(x, y); c.scale(R, R); c.lineJoin = 'round'; c.lineCap = 'round';
    c.fillStyle = 'rgba(110,70,30,0.16)'; ov(c, 0.25, 0.98, 1.35, 0.14); c.fill();
    if (B.tail !== 'none') thick(c, () => { c.moveTo(1.05, 0.62); c.quadraticCurveTo(1.45, 0.66, 1.42 + 0.06 * Math.sin(t / 380), 0.38); }, 0.15, p.tail || p.body, p.line, lw);
    // 朝天的四条小短腿
    [0.12, 0.4, 0.72, 1.0].forEach((lx, i) => {
      const sw = Math.sin(t / 520 + i * 1.7) * 0.08, ex = lx + sw, ey = -0.32 + Math.abs(sw) * 0.6;
      thick(c, () => { c.moveTo(lx, 0.3); c.lineTo(ex, ey); }, 0.22, p.paw, p.line, lw);
      ov(c, ex, ey - 0.02, 0.08, 0.06); fs(c, p.inner);
    });
    // 圆滚滚的身子（肚皮朝上）
    c.save(); c.translate(0.5, 0.55); c.scale(1, br);
    const g = c.createLinearGradient(0, -0.45, 0, 0.45); g.addColorStop(0, p.body); g.addColorStop(1, p.shade);
    if (B.fluffy) cloud(c, () => { ovAdd(c, 0, 0, 0.82, 0.44); for (let k = 0; k < 14; k++) { const a = k / 14 * TAU, bx = Math.cos(a) * 0.8, by = Math.sin(a) * 0.42; c.moveTo(bx + 0.14, by); c.arc(bx, by, 0.14, 0, TAU); } }, g, p.line, lw);
    else { ov(c, 0, 0, 0.85, 0.45); fs(c, g, p.line, lw); }
    c.save(); ov(c, 0, 0, 0.85, 0.45); c.clip();
    if (B.mark === 'spots') [[-0.4, 0.2], [0.1, 0.28], [0.45, 0.15]].forEach(([a, b2]) => { ov(c, a, b2, 0.07, 0.06); fs(c, p.mark); });
    if (['shiba', 'corgi', 'dach', 'cav'].indexOf(B.mark) >= 0) { ov(c, 0, 0.42, 0.9, 0.24); fs(c, p.tan); }
    ov(c, 0.05, -0.12, 0.55, 0.24); fs(c, 'rgba(255,255,255,0.55)'); // 软软的肚皮
    c.restore(); c.restore();
    // 倒过来的头
    c.save(); c.translate(-0.48, 0.5); c.rotate(PI - 0.3); c.scale(0.9, 0.9); c.translate(0, 0.08);
    earsBack(c, B, p, lw); drawHead(c, B, p, lw); earsFront(c, B, p, lw);
    face(c, B, p, 1, lw, false, true, false); // 不画嘴套：倒过来时像第三只眼
    ov(c, 0, 0.1, 0.11, 0.075); fs(c, p.nose);
    ov(c, 0.05, 0.25, 0.05, 0.07); fs(c, '#f39aac'); // 吐舌头
    c.restore();
    c.restore();
    // 飘起来的 z（用像素坐标画字，避免极小字号被放大后发糊）
    c.save(); c.fillStyle = '#8f80c9'; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let k = 0; k < 3; k++) {
      const f = (t / 1900 + k / 3) % 1;
      c.globalAlpha = 1 - f; c.font = 'bold ' + Math.round(R * (0.24 + f * 0.16)) + 'px sans-serif';
      c.fillText('z', x + R * (-0.2 + f * 0.45 + 0.05 * Math.sin(f * 8)), y + R * (-0.25 - f * 0.85));
    }
    c.restore();
  }

  function breedOf(kind, i) { const l = kind === CAT ? CAT_BREEDS : DOG_BREEDS; return l[((i % l.length) + l.length) % l.length]; }

  function draw(c, x, y, R, kind, bi, tier, o) {
    o = o || {};
    const B = breedOf(kind, bi), cat = kind === CAT;
    const p = Object.assign({}, BASE[kind], B.pal || {});
    const L = o.headOnly ? 0 : (tier - 1) * 0.3 * (B.long || 1);
    const lw = Math.max(0.075, 1.1 / R);
    c.save();
    c.translate(x, y);
    if (o.alpha != null) c.globalAlpha *= o.alpha;
    c.scale(R, R);
    if (o.headOnly) c.scale(o.sx || 1, o.sy || 1);
    else { c.translate(0, 1); c.scale(o.sx || 1, o.sy || 1); c.translate(0, -1); } // 以脚底为支点挤压 / 拉伸，像果冻
    c.lineJoin = 'round'; c.lineCap = 'round';
    if (!o.headOnly) { // 完整形态：头 + 延展身体 + 尾巴；headOnly 只画头（棋盘上身体另外连成一体）
      c.translate(-L * 0.35, 0.02);
      const x1 = -0.55, x2 = 0.55 + L;
      c.fillStyle = 'rgba(110,70,30,0.16)'; ov(c, (x1 + x2) / 2 + 0.1, 1.0, (x2 - x1) / 2 + 0.35, 0.14); c.fill();
      drawTail(c, B, p, x2, lw, o.t || 0);
      drawBody(c, B, p, x1, x2, lw);
      if (tier >= 2) {
        c.strokeStyle = p.line; c.lineWidth = lw * 0.6; c.globalAlpha *= 0.45; // 后腿鼓起来的一道弧线
        c.beginPath(); c.arc(x2 - 0.3, 0.74, 0.3, PI * 1.08, PI * 1.72); c.stroke(); c.globalAlpha /= 0.45;
        pawAt(c, p, x2 - 0.3, 0.945, 0.19, 0.105, lw); // 趴下来露出的后脚
      }
      for (const px of [-0.32, 0.12]) pawAt(c, p, px, 0.94, 0.17, 0.11, lw);
    }
    // 待机小动作：偶尔眨眼、偶尔歪一下头（绕脖子转几度，位置不动）
    const T = o.t || 0, still = o.still;
    const blink = !still && (T % 4300) < 140;
    const tp = (T % 7300) / 1100, tilt = still || tp >= 1 ? 0 : Math.sin(tp * PI) * 0.08 * (Math.floor(T / 7300) % 2 ? 1 : -1);
    c.save(); c.translate(0, 0.35); c.rotate(tilt); c.translate(0, -0.35);
    earsBack(c, B, p, lw);
    drawHead(c, B, p, lw);
    collar(c, B, p, lw, cat);
    earsFront(c, B, p, lw);
    face(c, B, p, tier, lw, cat, false, blink);
    c.restore();
    // 连 4 子：耳边一颗闪烁的小星星；连 5 子：头顶冒小爱心
    if (tier === 4) {
      const k = still ? 1 : 0.55 + 0.45 * Math.sin(T / 260);
      c.fillStyle = '#fff6c2'; star4(c, -1.0, -0.72, 0.2 * k); star4(c, -0.78, -1.0, 0.1 * (1.55 - k));
    } else if (tier === 5) {
      const f = still ? 0.3 : (T % 1500) / 1500;
      c.globalAlpha *= f < 0.15 ? f / 0.15 : 1 - (f - 0.15) / 0.85;
      c.fillStyle = '#ff8fa3'; smallHeart(c, -0.95 + 0.06 * Math.sin(f * 7), -0.8 - f * 0.4, 0.17);
    }
    c.restore();
  }

  // 连子数 → 品种：每方两套阵容，各 5 个品种，从小巧到气派排列
  // 数组里是品种在 CAT_BREEDS / DOG_BREEDS 中的下标，第 i 个对应连 i+1 子
  const id = (list, s) => list.findIndex(b => b.id === s);
  const LINEUPS = {
    [CAT]: [
      { name: '经典阵容', breeds: ['fold', 'ash', 'siamese', 'ragdoll', 'maine'].map(s => id(CAT_BREEDS, s)) },
      { name: '个性阵容', breeds: ['bobtail', 'blue', 'bengal', 'sphynx', 'persian'].map(s => id(CAT_BREEDS, s)) },
    ],
    [DOG]: [
      { name: '经典阵容', breeds: ['chihuahua', 'corgi', 'shiba', 'cavalier', 'samoyed'].map(s => id(DOG_BREEDS, s)) },
      { name: '个性阵容', breeds: ['poodle', 'frenchie', 'dalmatian', 'shihtzu', 'dachshund'].map(s => id(DOG_BREEDS, s)) },
    ],
  };
  function breedForTier(kind, lineup, tier) {
    const L = LINEUPS[kind][lineup % LINEUPS[kind].length];
    return L.breeds[Math.max(1, Math.min(5, tier)) - 1];
  }
  // 按连子数自动选品种来画
  function drawTier(c, x, y, R, kind, lineup, tier, o) { draw(c, x, y, R, kind, breedForTier(kind, lineup, tier), tier, o); }

  // 某个品种的毛色（棋盘上连体身体用）
  function colorsOf(kind, bi) { const B = breedOf(kind, bi); return Object.assign({}, BASE[kind], B.pal || {}); }

  const api = { CAT, DOG, CAT_BREEDS, DOG_BREEDS, LINEUPS, draw, drawTier, drawFlat, addEarPath, drawCatLick, drawDogSleep, breedOf, breedForTier, colorsOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.PetArt = api;
})(typeof window !== 'undefined' ? window : (typeof GameGlobal !== 'undefined' ? GameGlobal : (typeof globalThis !== 'undefined' ? globalThis : {})));
