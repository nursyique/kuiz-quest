// Lapisan data: Firebase Realtime Database, atau mod demo (localStorage + BroadcastChannel)
import { FIREBASE_CONFIG } from './config.js';

const FB_VERSION = '10.12.2';

export function isDemo() {
  return new URLSearchParams(location.search).has('demo') || !FIREBASE_CONFIG?.databaseURL;
}

export async function getBackend() {
  return isDemo() ? mockBackend() : firebaseBackend();
}

async function firebaseBackend() {
  const base = `https://www.gstatic.com/firebasejs/${FB_VERSION}`;
  const { initializeApp } = await import(`${base}/firebase-app.js`);
  const db = await import(`${base}/firebase-database.js`);
  const app = initializeApp(FIREBASE_CONFIG);
  const d = db.getDatabase(app);
  const r = p => db.ref(d, p);
  let offset = 0;
  db.onValue(r('.info/serverTimeOffset'), s => { offset = s.val() || 0; });
  return {
    mode: 'firebase',
    set: (p, v) => db.set(r(p), v),
    update: (p, v) => db.update(r(p), v),
    get: async p => (await db.get(r(p))).val(),
    on: (p, cb) => db.onValue(r(p), s => cb(s.val())),
    remove: p => db.remove(r(p)),
    transaction: async (p, fn) => {
      const res = await db.runTransaction(r(p), fn);
      return { committed: res.committed, value: res.snapshot.val() };
    },
    onDisconnectSet: (p, v) => db.onDisconnect(r(p)).set(v),
    now: () => Date.now() + offset,
  };
}

// ---------- Mod demo: semua tab dalam pelayar yang sama berkongsi data ----------
function mockBackend() {
  const KEY = 'qq-mock-db';
  const ch = new BroadcastChannel('qq-mock');
  const listeners = new Set();
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  const parts = p => p.split('/').filter(Boolean);
  const getAt = (tree, p) => parts(p).reduce((o, k) => (o == null ? null : o[k] ?? null), tree);
  const clean = v => (v === undefined ? null : JSON.parse(JSON.stringify(v)));
  function setAt(tree, p, v) {
    const ks = parts(p);
    if (!ks.length) return clean(v) || {};
    let o = tree;
    for (let i = 0; i < ks.length - 1; i++) { if (typeof o[ks[i]] !== 'object' || o[ks[i]] === null) o[ks[i]] = {}; o = o[ks[i]]; }
    const last = ks[ks.length - 1];
    if (v === null || v === undefined) delete o[last]; else o[last] = clean(v);
    return tree;
  }
  const related = (a, b) => a === b || a.startsWith(b + '/') || b.startsWith(a + '/') || a === '' || b === '';
  function notify(changed) {
    const tree = load();
    for (const l of listeners) if (related(changed, l.p)) l.cb(clean(getAt(tree, l.p)));
  }
  ch.onmessage = e => notify(e.data);
  function write(p, mut) {
    const tree = mut(load());
    localStorage.setItem(KEY, JSON.stringify(tree));
    notify(p); ch.postMessage(p);
  }
  return {
    mode: 'demo',
    set: async (p, v) => write(p, t => setAt(t, p, v)),
    update: async (p, obj) => write(p, t => {
      for (const [k, v] of Object.entries(obj)) t = setAt(t, `${p}/${k}`, v);
      return t;
    }),
    get: async p => clean(getAt(load(), p)),
    on: (p, cb) => {
      const l = { p, cb };
      listeners.add(l);
      setTimeout(() => cb(clean(getAt(load(), p))), 0);
      return () => listeners.delete(l);
    },
    remove: async p => write(p, t => setAt(t, p, null)),
    transaction: async (p, fn) => {
      const cur = clean(getAt(load(), p));
      const next = fn(cur);
      if (next === undefined) return { committed: false, value: cur };
      write(p, t => setAt(t, p, next));
      return { committed: true, value: next };
    },
    onDisconnectSet: async () => {},
    now: () => Date.now(),
  };
}
