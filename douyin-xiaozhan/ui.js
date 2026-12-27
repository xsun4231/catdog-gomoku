export function safeArea(snapshot, W, H, side) {
  const s = snapshot && snapshot.safeArea;
  if (s && s.right > s.left && s.bottom > s.top) return { left: s.left, top: s.top, right: s.right, bottom: s.bottom };
  return { left: W * side.x, top: H * 0.15, right: W * (1 - side.x), bottom: H * side.bottom };
}

export function boardFrame(FR) {
  const h = FR.y1 - FR.y0;
  return { wide: FR.w / (FR.x1 - FR.x0), top: FR.y0 / h, bottom: (FR.h - FR.y1) / h * FR.soil };
}

export function button(kit, t, b, id, label, style) {
  const { c } = kit, q = kit.bumpOf(id, t), r = b.h / 2, main = style === 'main';
  const pulse = main ? 1 + 0.018 * Math.sin(t / 300) : 1;
  c.save();
  c.translate(b.x + b.w / 2, b.y + b.h / 2);
  c.scale(pulse * (1 + q), pulse * (1 - q));
  c.fillStyle = main ? '#e8798f' : 'rgba(214,160,120,0.45)';
  kit.rr(-b.w / 2, -r + 3, b.w, b.h, r); c.fill();
  c.fillStyle = main ? '#ff93a8' : '#fffdf8';
  kit.rr(-b.w / 2, -r, b.w, b.h, r); c.fill();
  c.strokeStyle = main ? '#ffc3cf' : '#efd2b4';
  c.lineWidth = 1.5;
  c.stroke();
  c.font = 'bold ' + (main ? 17 : 15) + 'px ' + kit.font;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  if (main) {
    c.lineJoin = 'round';
    c.strokeStyle = 'rgba(214,90,120,0.6)';
    c.lineWidth = 3;
    c.strokeText(label, 0, 1);
  }
  c.fillStyle = main ? '#fff' : '#6b4a3a';
  c.fillText(label, 0, 1);
  c.restore();
}

export function undoButton(kit, t, b) {
  const { c } = kit, q = kit.bumpOf('undo', t), usable = kit.canUndo();
  c.save();
  if (!usable) c.globalAlpha = 0.45;
  button(kit, t, b, 'undo', '', 'plain');
  c.translate(b.x + b.w / 2, b.y + b.h / 2);
  c.scale(1 + q, 1 - q);
  c.font = 'bold 15px ' + kit.font;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = '#6b4a3a';
  c.fillText('悔一步', -b.w * 0.18, 1);
  for (let k = 0; k < kit.UNDO_MAX; k++) {
    c.fillStyle = usable && k < kit.undoLeft ? '#ff93a8' : 'rgba(107,74,58,0.18)';
    kit.paw(b.w * 0.14 + k * 15, 1, 6);
  }
  c.restore();
}

export function crown(kit, t, cx, base, size) {
  if (!kit.winner || t - kit.winAt < 500) return false;
  const { c } = kit, a = Math.min(1, (t - kit.winAt - 500) / 260), pop = a + kit.jelly(t - kit.winAt - 640, 0.12);
  c.save();
  c.globalAlpha = a;
  c.translate(cx, base);
  c.scale(pop, pop);
  const w = size / 0.6;
  const ok = kit.drawWinArt(t, t - kit.winAt, -w / 2, -w * 0.7, w, w);
  c.restore();
  return ok;
}
