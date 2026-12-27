(() => {
  const KEY = 'catdog-xiaozhan-archive';
  let scene = 'feed', shown = true, life = null, safe = null, memory = null;

  function area() {
    const w = innerWidth, h = innerHeight;
    if (scene === 'detail') return { safeArea: { left: 16, top: 64, right: w - 16, bottom: h - 20 }, avoidAreas: [] };
    return {
      safeArea: { left: 12, top: Math.round(h * .1), right: w - 12, bottom: Math.round(h * .88) },
      avoidAreas: [{ left: w - 61, top: Math.round(h * .47), right: w, bottom: Math.round(h * .865) }],
    };
  }
  function go(next) {
    scene = next;
    parent.postMessage({ scene }, '*');
    if (safe) safe(area());
    if (life) life({ type: 'scene', visible: shown, scene });
  }
  function read() { try { return localStorage.getItem(KEY) || memory; } catch (error) { return memory; } }

  window.dy = {
    deferFeedReady: () => () => {},
    enterDetail: async () => go('detail'),
    watchSafeArea(fn) { safe = fn; fn(area()); return { supportsChanges: true, unsubscribe() { safe = null; } }; },
    refreshSafeArea: area,
    vibrateShort() { if (navigator.vibrate) navigator.vibrate(15); },
    async loadArchive() { const archive = read(); return archive ? { ok: true, exist: true, archive } : { ok: true, exist: false }; },
    async saveArchive(text) { memory = text; try { localStorage.setItem(KEY, text); } catch (error) { console.warn('存档只留在这一次', error); } return { ok: true }; },
    onLifecycleChange(fn) { life = fn; fn({ type: 'init', visible: shown, scene }); },
  };
  addEventListener('message', e => { if (e.source === parent && e.data === 'back') go('feed'); });
  addEventListener('resize', () => { if (safe) safe(area()); });
  document.addEventListener('visibilitychange', () => {
    shown = !document.hidden;
    if (life) life({ type: shown ? 'show' : 'hide', visible: shown, scene });
  });
})();
