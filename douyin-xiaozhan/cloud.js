const GAP = 3000;

export function createCloud(snapshot, restore) {
  let loaded = false, loading = false, saving = false, dirty = false, broken = false;
  let nextRead = 0, nextWrite = 0, retry = GAP, timer = null, saved = null;

  function schedule() {
    if (!loaded || !dirty || saving || timer !== null) return;
    timer = setTimeout(save, Math.max(0, nextWrite - performance.now()));
  }

  async function save() {
    timer = null;
    saving = true;
    try {
      const text = JSON.stringify(snapshot());
      if (text !== saved) {
        const r = await dy.saveArchive(text);
        if (!r.ok) throw new Error([r.message, r.code, r.logid].join(' '));
        saved = text;
        nextWrite = performance.now() + GAP;
      }
      dirty = JSON.stringify(snapshot()) !== saved;
      retry = GAP;
    } catch (error) {
      console.warn('[云存档] 保存失败，稍后再试', error);
      nextWrite = performance.now() + retry;
      retry = Math.min(60000, retry * 2);
    } finally {
      saving = false;
      schedule();
    }
  }

  async function start() {
    if (loaded || loading || broken || performance.now() < nextRead) return;
    loading = true;
    try {
      const r = await dy.loadArchive();
      if (!r.ok) throw new Error([r.message, r.code, r.logid].join(' '));
      let record = null;
      if (r.exist) {
        try { record = JSON.parse(r.archive); } catch (error) { broken = true; throw error; }
        saved = r.archive;
      }
      loaded = true;
      restore(record);
      schedule();
    } catch (error) {
      console.warn('[云存档] 暂时读不到进度', error);
    } finally {
      nextRead = performance.now() + GAP;
      loading = false;
    }
  }

  return { start, changed() { dirty = true; if (loaded) schedule(); else void start(); } };
}
