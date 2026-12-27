import { boardFrame, button, crown, undoButton } from './ui.js';

const PANEL = 330;
const SIDE = 80;
const TOUCH = 48;

export function createTable(host) {
  let undo, restart, streak, leave, stay, again, panel;

  function drawStreak(kit) {
    const { c } = kit, live = kit.streak >= 2, note = kit.winner ? kit.streakNote : '';
    c.save();
    c.translate(streak.x + streak.w / 2, streak.y + streak.h / 2);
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
    if (note) line(note, 0, 16, '#d9603f');
    else {
      const best = live || kit.bestStreak >= 2;
      line(live ? kit.streak + ' 连胜' : '还没有连胜', best ? -10 : 0, live ? 18 : 14, live ? '#d9603f' : '#8a6a58');
      if (best) line('最高 ' + kit.bestStreak + ' 连胜', 12, 13, '#8a6a58');
    }
    c.restore();
  }

  return {
    zone: null,
    layout(kit) {
      const { W, H, FR } = kit, f = boardFrame(FR), wide = W >= H * 1.2;
      const inset = host.insets(W, H);
      const top = inset.top, bottom = H - inset.bottom, high = bottom - top;
      const over = 1 + f.top + f.bottom;
      let u, size, board, title, turn, px, py;
      if (wide) {
        u = Math.max(0.6, Math.min(1.7, Math.min(high / 600, (W - SIDE) / 1100)));
        const gap = 36 * u, room = W - SIDE - 32 - PANEL * u - gap;
        size = Math.floor((Math.min(high / over, room / f.wide) - 16) / 15) * 15;
        const S = size + 16, left = (W - SIDE - S * f.wide - gap - PANEL * u) / 2;
        board = { x: Math.round(left + (S * f.wide - size) / 2), y: Math.round(top + (high - S * over) / 2 + S * f.top + 8), size, cell: size / 15 };
        px = left + S * f.wide + gap;
        py = board.y + size / 2 - 190 * u;
        title = { x: px + PANEL * u / 2, y: py + 66 * u, w: PANEL * u, h: 130 * u };
        turn = { x: px + PANEL * u / 2, y: py + 178 * u, h: 62 * u, ui: 1.25 * u };
        panel = { x: px, y: py + 236 * u, u };
      } else {
        u = Math.max(0.6, Math.min(1.4, Math.min(W / 390, high / 720)));
        const head = 84 * u, below = 156 * u;
        size = Math.floor((Math.min((high - head - below) / over, (W - 8) / f.wide) - 16) / 15) * 15;
        const S = size + 16, y = top + Math.max(0, (high - head - below - S * over) / 2);
        board = { x: Math.round((W - size) / 2), y: Math.round(y + head + S * f.top + 8), size, cell: size / 15 };
        const end = y + head + S * over;
        title = { x: W / 2, y: y + head / 2, w: Math.min(W - 24, 340 * u), h: head };
        turn = { x: W / 2, y: end + 30 * u, h: 46 * u, ui: 1.05 * u };
        panel = { x: (W - PANEL * u) / 2, y: end + 62 * u, u };
      }
      undo = { x: 0, y: 0, w: 190, h: TOUCH };
      restart = { x: 206, y: 0, w: 124, h: TOUCH };
      streak = { x: 0, y: 54, w: PANEL, h: 44 };
      leave = { x: 0, y: 0, w: 159, h: TOUCH };
      stay = { x: 171, y: 0, w: 159, h: TOUCH };
      again = { x: 40, y: 0, w: 250, h: TOUCH };
      return { board, turn, title };
    },
    draw(kit, t) {
      const { c, L } = kit;
      kit.drawBoard(t);
      if (!crown(kit, t, L.title.x, L.title.y + L.title.h * 0.52, L.title.h * 1.1)) kit.drawTitleArt(t, L.title.x, L.title.y, L.title.w, L.title.h * 0.86);
      kit.drawSides(t, kit.asking ? kit.countsAsLoss() ? '重开这局算输' : '重开不算输赢' : '');
      c.save();
      c.translate(panel.x, panel.y);
      c.scale(panel.u, panel.u);
      if (kit.asking) {
        button(kit, t, leave, 'leave', '重新开局', 'plain');
        button(kit, t, stay, 'stay', '接着下', 'main');
      } else {
        if (kit.winner) button(kit, t, again, 'restart', '再来一局', 'main');
        else {
          undoButton(kit, t, undo);
          button(kit, t, restart, 'restart', '重开', 'plain');
        }
        drawStreak(kit);
      }
      c.restore();
    },
    tap(kit, x, y, cell) {
      const a = (x - panel.x) / panel.u, b = (y - panel.y) / panel.u;
      if (kit.asking) {
        if (kit.hit(leave, a, b)) kit.giveUp(); else kit.stay();
      } else if (kit.winner) {
        if (kit.hit(again, a, b)) { kit.bump('restart'); kit.restart(); }
      } else if (kit.hit(undo, a, b)) { if (kit.undo()) kit.bump('undo'); }
      else if (kit.hit(restart, a, b)) { kit.bump('restart'); kit.askRestart(); }
      else kit.play(cell);
    },
  };
}
