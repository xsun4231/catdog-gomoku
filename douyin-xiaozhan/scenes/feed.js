import { boardFrame, button, crown, safeArea } from '../ui.js';

const CELLS = 7;
const TOUCH = 48;

export function createFeed(host) {
  let restart, enter;
  const label = kit => !kit.tight ? '回大棋盘接着下' : kit.winner ? '去大棋盘再战' : kit.moveCount ? '换大棋盘接着下' : '去大棋盘玩';

  return {
    zone: { x: 4, y: 4, n: CELLS },
    layout(kit) {
      const { W, H, FR } = kit, f = boardFrame(FR), safe = safeArea(host.snapshot, W, H, { x: 0.05, bottom: 0.78 });
      const avoid = (host.snapshot && host.snapshot.avoidAreas || []).filter(a => a.left > W / 2);
      const right = Math.min(safe.right, host.snapshot && host.snapshot.safeArea ? W : W * 0.84, ...avoid.map(a => a.left)) - 1;
      const headH = 58, turnH = 44, gap = 12, room = safe.bottom - safe.top - headH - turnH - gap - TOUCH - 4;
      let size = Math.min((right - safe.left), (room / (1 + f.top + f.bottom)) - 16, 460);
      let cx = Math.min(W / 2, right - size / 2);
      const overhang = (size + 16) * f.wide / 2 - cx - 2;
      if (overhang > 0) {
        size = Math.min(size, 2 * (right + 2 - 8 * f.wide) / (1 + f.wide));
        cx = Math.min(W / 2, right - size / 2);
      }
      size = Math.floor(size / CELLS) * CELLS;
      const S = size + 16, total = headH + turnH + S * (1 + f.top + f.bottom) + gap + TOUCH;
      let y = safe.top + Math.max(0, (safe.bottom - safe.top - total) / 2);
      const title = { x: W / 2, y: y + headH * 0.42, w: Math.min(safe.right - safe.left, 300), h: headH };
      y += headH;
      const turn = { x: W / 2, y: y + turnH / 2 + 2, h: turnH - 4, ui: 1 };
      y += turnH + S * f.top;
      const board = { x: Math.round(cx - size / 2), y: Math.round(y + 8), size, cell: size / 15 };
      y += S * (1 + f.bottom) + gap;
      const rowW = Math.min(right - safe.left, 330), rx = Math.max(safe.left, Math.min(W / 2, right - rowW / 2) - rowW / 2);
      restart = { x: rx, y, w: 104, h: TOUCH };
      enter = { x: rx + 114, y, w: rowW - 114, h: TOUCH };
      return { board, turn, title, crown: { x: cx, y: board.y - 6, size: Math.min(104, headH + turnH * 0.3) } };
    },
    draw(kit, t) {
      const { L } = kit;
      kit.drawBoard(t);
      if (!crown(kit, t, L.title.x, L.title.y + L.title.h * 0.5, L.title.h * 1.15)) kit.drawTitleArt(t, L.title.x, L.title.y, L.title.w, L.title.h * 0.86);
      kit.drawSides(t, kit.asking ? '真的不下了？' : !kit.tight && !kit.winner ? '这局在大棋盘上' : '');
      button(kit, t, restart, 'restart', kit.asking ? '重新开局' : kit.winner ? '再来一局' : '重开', 'plain');
      button(kit, t, enter, 'enter', kit.asking ? '接着下' : label(kit), 'main');
    },
    tap(kit, x, y, cell) {
      if (kit.hit(restart, x, y)) {
        kit.bump('restart');
        if (kit.asking) kit.giveUp(); else kit.askRestart();
      } else if (kit.hit(enter, x, y)) {
        kit.bump('enter');
        if (kit.asking) kit.stay(); else host.enterDetail();
      } else if (kit.asking) kit.stay();
      else if (kit.tight) kit.play(cell);
    },
  };
}
