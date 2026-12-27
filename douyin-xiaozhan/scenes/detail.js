import { boardFrame, button, crown, safeArea, undoButton } from '../ui.js';

const TOUCH = 48;

export function createDetail(host) {
  let undo, restart, streak, leave, stay, again;

  function drawStreak(kit, t) {
    const { c } = kit, b = streak, live = kit.streak >= 2, note = kit.winner ? kit.streakNote : '';
    c.save();
    c.translate(b.x + b.w / 2, b.y + b.h / 2);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    c.strokeStyle = 'rgba(255,253,248,0.9)';
    c.lineWidth = 4;
    const line = (text, y, size, color) => {
      c.font = 'bold ' + size + 'px ' + kit.font;
      c.strokeText(text, 0, y);
      c.fillStyle = color;
      c.fillText(text, 0, y);
    };
    if (note) line(note, 0, 14, '#d9603f');
    else {
      line(live ? kit.streak + ' 连胜' : '还没有连胜', live || kit.bestStreak >= 2 ? -9 : 0, live ? 15 : 13, live ? '#d9603f' : '#8a6a58');
      if (live || kit.bestStreak >= 2) line('最高 ' + kit.bestStreak + ' 连胜', 10, 12, '#8a6a58');
    }
    c.restore();
  }

  return {
    zone: null,
    layout(kit) {
      const { W, H, FR } = kit, f = boardFrame(FR), safe = safeArea(host.snapshot, W, H, { x: 0.12, bottom: 0.9 });
      const headH = 78, turnH = 48, gap = 8, sw = safe.right - safe.left;
      const room = safe.bottom - safe.top - headH - turnH - gap * 2 - TOUCH;
      const size = Math.floor(Math.min((Math.min(W, 900) - 6) / f.wide - 16, room / (1 + f.top + f.bottom) - 16) / 15) * 15;
      const S = size + 16, total = headH + turnH + S * (1 + f.top + f.bottom) + gap * 2 + TOUCH;
      let y = safe.top + Math.max(0, (safe.bottom - safe.top - total) * 0.42);
      const title = { x: W / 2, y: y + headH * 0.5, w: Math.min(sw, 340), h: headH };
      y += headH + S * f.top;
      const board = { x: Math.round((W - size) / 2), y: Math.round(y + 8), size, cell: size / 15 };
      y += S * (1 + f.bottom) + gap;
      const turn = { x: W / 2, y: y + turnH / 2, h: turnH, ui: 1.05 };
      y += turnH + gap;
      const rowW = Math.min(sw - 8, 340), rx = (W - rowW) / 2, free = rowW - 20;
      undo = { x: rx, y, w: free * 0.42, h: TOUCH };
      restart = { x: undo.x + undo.w + 10, y, w: free * 0.25, h: TOUCH };
      streak = { x: restart.x + restart.w + 10, y, w: free * 0.33, h: TOUCH };
      leave = { x: rx, y, w: (rowW - 12) / 2, h: TOUCH };
      stay = { x: leave.x + leave.w + 12, y, w: leave.w, h: TOUCH };
      again = { x: rx, y, w: free * 0.67 + 10, h: TOUCH };
      return { board, turn, title };
    },
    draw(kit, t) {
      const { L } = kit;
      kit.drawBoard(t);
      if (!crown(kit, t, L.title.x, L.title.y + L.title.h * 0.52, L.title.h * 1.1)) kit.drawTitleArt(t, L.title.x, L.title.y, L.title.w, L.title.h * 0.86);
      kit.drawSides(t, kit.asking ? kit.countsAsLoss() ? '重开这局算输' : '重开不算输赢' : '');
      if (kit.asking) {
        button(kit, t, leave, 'leave', '重新开局', 'plain');
        button(kit, t, stay, 'stay', '接着下', 'main');
        return;
      }
      if (kit.winner) button(kit, t, again, 'restart', '再来一局', 'main');
      else {
        undoButton(kit, t, undo);
        button(kit, t, restart, 'restart', '重开', 'plain');
      }
      drawStreak(kit, t);
    },
    tap(kit, x, y, cell) {
      if (kit.asking) {
        if (kit.hit(leave, x, y)) kit.giveUp(); else kit.stay();
      } else if (kit.winner) {
        if (kit.hit(again, x, y)) { kit.bump('restart'); kit.restart(); }
      } else if (kit.hit(undo, x, y)) { if (kit.undo()) kit.bump('undo'); }
      else if (kit.hit(restart, x, y)) { kit.bump('restart'); kit.askRestart(); }
      else kit.play(cell);
    },
  };
}
