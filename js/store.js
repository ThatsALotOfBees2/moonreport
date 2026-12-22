// One small document store with two homes:
//  - inside Claude: the page's shared database, live for everyone it is shared with
//  - anywhere else: this browser's IndexedDB
// Screens only use put / remove / addPhoto / photoUrl and never care which one it is.

import { useState, useEffect } from '../vendor/preact-htm.js';
import { uid } from './logic.js';

export const COLLECTIONS = ['locations', 'people', 'templates', 'audits', 'tasks', 'plans'];

export const store = {
  mode: 'loading',      // loading | shared | local | memory
  slow: false, readOnly: false, error: '', photos: true, saving: 0, busy: '', part: null,
  data: Object.fromEntries(COLLECTIONS.map(c => [c, []]))
};

const listeners = new Set();
const emit = () => listeners.forEach(f => f());
export function useStore() {
  const [, tick] = useState(0);
  useEffect(() => {
    const f = () => tick(n => n + 1);
    listeners.add(f); f(); // catch up: storage may have finished opening before this ran
    return () => listeners.delete(f);
  }, []);
  return store;
}
export const find = (col, id) => store.data[col].find(x => x.id === id);
export const nameOf = (col, id, none = 'Nobody') => find(col, id)?.name || none;

let db = null, assets = null, downloads = null, idb = null;

/* ---------- writes: one at a time per document, bursts merged ---------- */
const queue = new Map(); // "col/id" -> { next, timer, running }
const wait = ms => new Promise(r => setTimeout(r, ms));

function setLocal(col, id, doc) {
  const rest = store.data[col].filter(x => x.id !== id);
  store.data = { ...store.data, [col]: doc ? [...rest, doc] : rest };
}

export function put(col, doc, { delay = 0 } = {}) {
  const clean = JSON.parse(JSON.stringify({ ...doc, id: doc.id || uid() }));
  setLocal(col, clean.id, clean);
  enqueue(col, clean.id, { doc: clean }, delay);
  emit();
  return clean;
}
export function remove(col, id) {
  setLocal(col, id, null);
  enqueue(col, id, { gone: true }, 0);
  emit();
}

function enqueue(col, id, op, delay) {
  const key = col + '/' + id, q = queue.get(key) || {};
  q.next = op; queue.set(key, q);
  clearTimeout(q.timer);
  if (delay) q.timer = setTimeout(() => drain(key, q), delay); else drain(key, q);
}

async function drain(key, q) {
  if (q.running) return;
  let refused = false;
  q.running = true; store.saving++; emit();
  while (q.next) {
    const op = q.next; q.next = null;
    try { await write(key, op); store.error = ''; refused = false; }
    catch (e) { fail(e); refused = true; }
  }
  q.running = false; store.saving--;
  if (!q.next) queue.delete(key);
  if (refused && store.mode === 'shared') apply(key.split('/')[0]); // put back what is really saved
  emit();
}

async function write(key, op, tries = 0) {
  const [col, id] = key.split('/');
  if (store.mode === 'shared') {
    try { const ref = db.doc(key); return await (op.gone ? ref.delete() : ref.set(op.doc)); }
    catch (e) {
      if ((e.code === 'resource_exhausted' || e.code === 'unavailable') && tries < 5) {
        await wait(400 * 2 ** tries + Math.random() * 300);
        return write(key, op, tries + 1);
      }
      throw e;
    }
  }
  if (idb) return tx(col, 'readwrite', s => op.gone ? s.delete(id) : s.put(op.doc));
}

function fail(e) {
  if (e.code === 'invalid_argument') { store.readOnly = true; store.error = 'You can look around, but you don’t have permission to change anything here. That last change was not saved.'; }
  else if (e.code === 'quota_exceeded') store.error = 'Storage is full, so that change was not saved. Delete some old audits and try again.';
  else store.error = 'That change was not saved. Check your connection, then try again.';
  console.error('save failed', e);
}

// Anything typed in the last moment is written before the page goes away.
const flush = () => queue.forEach((q, key) => { clearTimeout(q.timer); if (q.next) drain(key, q); });
addEventListener('pagehide', flush);
addEventListener('visibilitychange', () => document.hidden && flush());

// Shown over the whole app while many records are being added or removed.
export function busy(text, part = null) { store.busy = text; store.part = part; emit(); }

export async function settle() { while (queue.size) { flush(); await wait(15); } }

/* ---------- browser storage ---------- */
const openIdb = () => new Promise((ok, no) => {
  const r = indexedDB.open('moonreport', 1);
  r.onupgradeneeded = () => [...COLLECTIONS, 'photos'].forEach(c => r.result.createObjectStore(c, { keyPath: 'id' }));
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
const tx = (name, mode, fn) => new Promise((ok, no) => {
  const t = idb.transaction(name, mode), r = fn(t.objectStore(name));
  t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error);
});

async function startLocal() {
  try {
    idb = await openIdb();
    const all = await Promise.all(COLLECTIONS.map(c => tx(c, 'readonly', s => s.getAll())));
    store.data = Object.fromEntries(COLLECTIONS.map((c, i) => [c, all[i]]));
    store.mode = 'local';
  } catch { idb = null; store.mode = 'memory'; }
  emit();
}

/* ---------- shared storage ---------- */
const saved = {}; // the last confirmed copy of each collection
function apply(col) {
  // Keep our own unsaved edits; take everything else from the store.
  const mine = id => queue.has(col + '/' + id);
  store.data = { ...store.data, [col]: [...(saved[col] || []).filter(x => !mine(x.id)), ...store.data[col].filter(x => mine(x.id))] };
}
function startShared() {
  const ready = new Set();
  const late = setTimeout(() => { store.slow = true; emit(); }, 10000);
  for (const col of COLLECTIONS) {
    db.collection(col).onSnapshot(snap => {
      saved[col] = snap.docs.map(d => ({ ...d.data(), id: d.id }));
      apply(col);
      if (!snap.metadata.fromCache) ready.add(col);
      if (ready.size === COLLECTIONS.length) { clearTimeout(late); store.slow = false; store.mode = 'shared'; }
      emit();
    }, e => {
      clearTimeout(late); store.slow = false;
      store.error = 'Lost the connection to the saved data. Reload the page to carry on.';
      if (store.mode === 'loading') store.mode = 'broken';
      console.error('listen failed', col, e); emit();
    });
  }
}

export async function start() {
  if (!window.claude?.use) return startLocal();
  const late = setTimeout(() => { store.slow = true; emit(); }, 10000);
  const use = n => window.claude.use(n).catch(() => null);
  [db, assets, downloads] = await Promise.all([use('db'), use('assets'), use('downloads')]);
  clearTimeout(late); store.slow = false;
  if (!db) return startLocal();
  store.photos = !!assets;
  startShared();
}

/* ---------- photos ---------- */
async function shrink(file, side = 1280) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode();
    const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('empty')), 'image/jpeg', 0.82));
  } finally { URL.revokeObjectURL(url); }
}
const local = new Map(); // photo id -> object URL

export async function addPhoto(file) {
  let blob;
  try { blob = await shrink(file); } catch { throw new Error('That file could not be read as a photo. Try a JPEG or PNG.'); }
  if (assets) {
    try { return 'a:' + (await assets.upload(blob)).id; }
    catch (e) { throw new Error(e.message || 'The photo did not upload. Try again.'); }
  }
  const id = 'p:' + uid();
  local.set(id, URL.createObjectURL(blob));
  if (idb) await tx('photos', 'readwrite', s => s.put({ id, blob }));
  return id;
}
export async function photoUrl(ref) {
  if (ref.startsWith('a:')) return '/_blob/' + encodeURIComponent(ref.slice(2));
  if (!local.has(ref) && idb) {
    const row = await tx('photos', 'readonly', s => s.get(ref));
    if (row) local.set(ref, URL.createObjectURL(row.blob));
  }
  return local.get(ref) || '';
}

/* ---------- files out ---------- */
export const canSave = () => !!downloads || !window.claude?.use;
export async function saveFile(filename, data) {
  if (downloads) {
    try { await downloads.save({ filename, data }); return true; }
    catch (e) { if (e.code === 'declined') return false; throw new Error('The file could not be saved here. Open the page in a browser and try again.'); }
  }
  const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data]));
  Object.assign(document.createElement('a'), { href: url, download: filename }).click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return true;
}
