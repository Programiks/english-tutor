// Persistence: memory + localStorage cache + Claude db (per-user private subtree).
// Docs: settings, profile, stats, state, course. Lists: words, mistakes, lessons, tests, interviews, answers.
import { caps, capReady } from './caps.js';

const LS_KEY = 'tutor.v1';
export const DOCS = ['settings', 'profile', 'stats', 'state', 'course'];
export const LISTS = ['words', 'mistakes', 'lessons', 'tests', 'interviews', 'answers', 'grammar'];

const blank = () => ({ docs: Object.fromEntries(DOCS.map(d => [d, {}])), lists: Object.fromEntries(LISTS.map(l => [l, {}])) });
let mem = blank();
let base = null;       // 'data/users/<id>' once db is ready
let dbOk = false;
const subs = new Set();
export const onStore = fn => { subs.add(fn); return () => subs.delete(fn); };
const emit = what => subs.forEach(fn => { try { fn(what); } catch (e) { console.error(e); } });

function saveLocal() { try { localStorage.setItem(LS_KEY, JSON.stringify(mem)); } catch {} }
function loadLocal() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return;
    const d = JSON.parse(raw);
    const b = blank();
    for (const k of DOCS) b.docs[k] = d.docs?.[k] || {};
    for (const k of LISTS) b.lists[k] = d.lists?.[k] || {};
    mem = b;
  } catch {}
}

export const doc = name => mem.docs[name];
export const list = name => Object.values(mem.lists[name]);
export const item = (name, id) => mem.lists[name][id];
export const isSynced = () => dbOk;

// One write at a time per db document.
const queues = new Map();
function dbWrite(path, fn) {
  const prev = queues.get(path) || Promise.resolve();
  const next = prev.then(fn).catch(e => console.warn('db write', path, e?.code || e));
  queues.set(path, next);
  return next;
}
const clean = o => JSON.parse(JSON.stringify(o));
const listRef = name => caps.db.doc(base + '/lists').collection(name);

export function setDoc(name, patch) {
  mem.docs[name] = { ...mem.docs[name], ...patch };
  saveLocal(); emit(name);
  if (dbOk) { const v = clean(mem.docs[name]); dbWrite(base + '/' + name, () => caps.db.doc(base + '/' + name).set(v)); }
}

export function putItem(name, id, value) {
  mem.lists[name][id] = { ...value, id };
  saveLocal(); emit(name);
  if (dbOk) { const v = clean(mem.lists[name][id]); dbWrite(`${base}/lists/${name}/${id}`, () => listRef(name).doc(id).set(v)); }
}

export function delItem(name, id) {
  delete mem.lists[name][id];
  saveLocal(); emit(name);
  if (dbOk) dbWrite(`${base}/lists/${name}/${id}`, () => listRef(name).doc(id).delete());
}

export async function resetAll() {
  const old = mem;
  mem = blank(); saveLocal(); emit('*');
  if (!dbOk) return;
  for (const d of DOCS) if (Object.keys(old.docs[d]).length) await dbWrite(base + '/' + d, () => caps.db.doc(base + '/' + d).delete());
  for (const l of LISTS) for (const id of Object.keys(old.lists[l])) await dbWrite(`${base}/lists/${l}/${id}`, () => listRef(l).doc(id).delete());
}

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// Start: local cache first (instant), then db as the source of truth.
export async function initStore() {
  loadLocal();
  emit('*');
  const [db, user] = await Promise.all([capReady('db'), capReady('user')]);
  if (!db || !user) return;
  let id = null;
  try { id = await user.id(); } catch {}
  if (!id) return;
  base = 'data/users/' + id;
  const timeout = new Promise((_, rej) => setTimeout(() => rej({ code: 'timeout' }), 10000));
  try {
    const read = Promise.all([
      Promise.all(DOCS.map(d => db.doc(base + '/' + d).get())),
      Promise.all(LISTS.map(l => db.doc(base + '/lists').collection(l).get())),
    ]);
    const [docSnaps, listSnaps] = await Promise.race([read, timeout]);
    const cached = docSnaps.some(s => s.metadata?.fromCache) || listSnaps.some(s => s.metadata?.fromCache);
    const remote = blank();
    let any = false;
    docSnaps.forEach((s, i) => { if (s.exists) { remote.docs[DOCS[i]] = { ...s.data() }; any = true; } });
    listSnaps.forEach((q, i) => q.docs.forEach(s => { remote.lists[LISTS[i]][s.id] = { ...s.data(), id: s.id }; any = true; }));
    if (any) {
      mem = remote; saveLocal(); dbOk = true; emit('*');
    } else if (!cached) {
      dbOk = true;
      // First time with db: move what this device already has (the user's own data) up.
      for (const d of DOCS) if (Object.keys(mem.docs[d]).length) setDoc(d, {});
      for (const l of LISTS) for (const [k, v] of Object.entries(mem.lists[l])) putItem(l, k, v);
      emit('*');
    }
  } catch (e) {
    console.warn('db read failed, staying local', e?.code || e);
  }
}
