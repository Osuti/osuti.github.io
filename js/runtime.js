/* Osuti veebiversiooni käituskeskkond.
   Asendab Claude'i juhtpaneeli käituskeskkonna: laeb andmefailid kaustast data/,
   arvutab tuletatud väärtused ja joonistab lehe osad (dash.draw). */
(function () {
  'use strict';
  const datasets = {};   // id -> {rows, meta}
  const calcs = {};      // id -> {inputs, fn}
  const calcCache = {};
  const draws = {};      // name -> fn | {mount, update, unmount}
  const made = new WeakMap();
  const drawn = new WeakSet();
  const dirty = new Set();
  const onDataFns = [];
  let params = {};
  let ready = false;
  let started = false;

  function rowsOf(id, seen) {
    if (datasets[id]) return datasets[id].rows;
    if (calcs[id]) { const v = calcValue(id, seen); return v == null ? [] : v; }
    return [];
  }
  function calcValue(id, seen) {
    if (id in calcCache) return calcCache[id];
    seen = seen || new Set();
    if (seen.has(id)) return null;
    seen.add(id);
    const c = calcs[id];
    let v = null;
    try { v = c.fn(...(c.inputs || []).map((i) => rowsOf(i, seen))); }
    catch (e) { console.error('Arvutus ebaõnnestus:', id, e); v = null; }
    calcCache[id] = v;
    return v;
  }
  function withColumns(rows) {
    if (Array.isArray(rows) && rows.length && rows[0] && typeof rows[0] === 'object' && !rows.columns) {
      rows.columns = Object.keys(rows[0]);
    }
    return rows;
  }

  const dash = {
    colors: ['#3b6fb6', '#d0693c', '#3d9a6a', '#8a5cc0', '#c49a1e', '#c24a7c', '#3fa1b3', '#7d7a73', '#a5483b', '#5f8f2e'],
    data(id) {
      if (datasets[id]) {
        return { status: 'ok', data: withColumns(datasets[id].rows), columns: datasets[id].rows.columns, meta: datasets[id].meta || [], message: '', refreshing: false, truncated: false };
      }
      if (calcs[id]) {
        if (!ready) return { status: 'loading', data: null, message: '', refreshing: false, truncated: false };
        const v = calcValue(id);
        if (v == null) return { status: 'error', data: null, message: 'Arvutus ebaõnnestus', refreshing: false, truncated: false };
        return { status: 'ok', data: withColumns(v), columns: Array.isArray(v) ? v.columns : undefined, message: '', refreshing: false, truncated: false };
      }
      return { status: ready ? 'missing' : 'loading', data: [], message: '', refreshing: false, truncated: false };
    },
    calc(id, spec) { calcs[id] = spec; delete calcCache[id]; },
    loader() {},
    onData(fn) { onDataFns.push(fn); if (started) { try { fn(); } catch (e) { console.error(e); } } },
    draw(name, fn) {
      if (fn === undefined) { runDraw(name, true); return; }
      draws[name] = fn;
    },
    refresh() {},
    params() { return Object.assign({}, params); },
    setParams(p) { Object.assign(params, p); runAll(true); },
    resetParams() { params = {}; runAll(true); },
    setLink(id) {
      try { history.replaceState(null, '', id ? '#' + id : location.pathname + location.search); } catch (e) { /* ignore */ }
    },
  };
  window.dash = dash;
  window.claude = { use: () => Promise.reject(new Error('Pole veebiversioonis saadaval')) };

  function isVisible(el) { return !el.closest('[hidden]'); }
  function isNested(el) { return !!(el.parentElement && el.parentElement.closest('[data-draw]')); }

  function callDraw(name, el) {
    const fn = draws[name];
    if (!fn) return;
    try {
      if (typeof fn === 'function') fn(el);
      else {
        if (!made.has(el)) { el.replaceChildren(); made.set(el, fn.mount ? fn.mount(el) : undefined); }
        if (fn.update) fn.update(el, made.get(el));
      }
      drawn.add(el);
      el.classList.remove('dash-skeleton');
    } catch (e) {
      console.error('Joonistus ebaõnnestus:', name, e);
    }
  }
  function runDraw(name, force) {
    if (!started) return;
    document.querySelectorAll('[data-draw="' + name + '"]').forEach((el) => {
      if (isNested(el)) return;
      if (!isVisible(el)) { dirty.add(el); return; }
      if (force || !drawn.has(el) || dirty.has(el)) { dirty.delete(el); callDraw(name, el); }
    });
  }
  function runAll(force) {
    if (!started) return;
    onDataFns.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } });
    Object.keys(draws).forEach((n) => runDraw(n, force));
  }
  window.__osutiRunAll = runAll;

  // Uuesti joonistamine, kui vahekaart avatakse või akna laius muutub
  let pend = 0;
  function schedule(force) {
    if (pend) return;
    pend = requestAnimationFrame(() => { pend = 0; runAll(force); });
  }
  new MutationObserver((list) => {
    if (list.some((m) => m.attributeName === 'hidden')) schedule(false);
  }).observe(document.documentElement, { attributes: true, subtree: true, attributeFilter: ['hidden'] });
  let lastW = window.innerWidth;
  let rt = 0;
  window.addEventListener('resize', () => {
    if (Math.abs(window.innerWidth - lastW) < 2) return;
    clearTimeout(rt);
    rt = setTimeout(() => { lastW = window.innerWidth; runAll(true); }, 150);
  });

  async function loadScripts(list) {
    for (const src of list) {
      await new Promise((res) => {
        const s = document.createElement('script');
        s.src = src;
        s.onload = res;
        s.onerror = () => { console.error('Skripti laadimine ebaõnnestus:', src); res(); };
        document.body.appendChild(s);
      });
    }
  }

  async function boot() {
    const cfg = window.OSUTI;
    const status = document.getElementById('osuti-status');
    try {
      const meta = await fetch('data/meta.json', { cache: 'no-cache' }).then((r) => r.json());
      await Promise.all(meta.datasets.map(async (d) => {
        const j = await fetch('data/' + d.id + '.json', { cache: 'no-cache' }).then((r) => r.json());
        datasets[d.id] = { rows: Array.isArray(j) ? j : (j.rows || []), meta: j.meta || [] };
      }));
      const upd = document.getElementById('osuti-updated');
      if (upd && meta.updated) {
        const dt = new Date(meta.updated);
        upd.textContent = 'Andmed uuendatud ' + dt.toLocaleDateString('et-EE', { day: 'numeric', month: 'numeric', year: 'numeric' }) + ' kell ' + dt.toLocaleTimeString('et-EE', { hour: '2-digit', minute: '2-digit' });
      }
      ready = true;
      await loadScripts(cfg.scripts);
      started = true;
      if (status) status.hidden = true;
      runAll(true);
    } catch (e) {
      console.error(e);
      if (status) { status.hidden = false; status.textContent = 'Andmete laadimine ebaõnnestus. Proovi lehte uuesti laadida.'; }
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
