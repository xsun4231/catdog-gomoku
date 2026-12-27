const NAMES = ['greet', 'winCat', 'winDog', 'winDraw', 'up3', 'up4', 'up5'];
for (let k = 1; k <= 5; k++) NAMES.push('cat' + k, 'dog' + k);

const clips = {};
const pending = new Set();
let ctx = null, loading = false, visible = false;

function wake() {
  if (!ctx || ctx.state === 'running' || ctx.state === 'closed' || !ctx.resume) return;
  const r = ctx.resume();
  if (r && r.catch) r.catch(() => {});
}

function load() {
  if (loading) return;
  loading = true;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  NAMES.forEach(name => fetch('audio/' + name + '.mp3')
    .then(r => r.arrayBuffer())
    .then(data => new Promise((ok, no) => { const r = ctx.decodeAudioData(data, ok, no); if (r && r.catch) r.catch(no); }))
    .then(clip => { clips[name] = clip; })
    .catch(error => console.warn('[音效] ' + name + ' 没有加载出来', error)));
}

function play(name, delay = 0) {
  if (!visible || !clips[name]) return;
  wake();
  const s = ctx.createBufferSource();
  s.buffer = clips[name];
  s.connect(ctx.destination);
  s.onended = () => pending.delete(s);
  pending.add(s);
  s.start(ctx.currentTime + delay);
}

export const Sfx = {
  load,
  setVisible(on) {
    visible = on;
    if (on) { wake(); return; }
    pending.forEach(s => { try { s.stop(); } catch (error) { console.warn('[音效] 停止失败', error); } });
    pending.clear();
    if (ctx && ctx.suspend && ctx.state === 'running') ctx.suspend();
  },
  hello() { play('greet'); },
  greet() {},
  setMuted() {},
  unlock() { load(); wake(); },
  place(kind, tier) { play((kind === 1 ? 'cat' : 'dog') + Math.max(1, Math.min(5, tier))); },
  tierUp(tier) { play('up' + Math.max(3, Math.min(5, tier))); },
  win(kind, delay) { play(kind === 1 ? 'winCat' : kind === 2 ? 'winDog' : 'winDraw', delay); },
};
