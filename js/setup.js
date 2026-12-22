import { store, put, remove, settle, busy, COLLECTIONS } from './store.js';
import { starters } from './templates.js';
import { sample } from './sample.js';
import { memo, toast } from './ui.js';

export async function addSample() {
  const s = sample(), total = Object.values(s).flat().length;
  let done = 0;
  busy('Adding the sample chain…', 0);
  for (const col of ['people', 'locations', 'templates', 'audits', 'tasks', 'plans']) {
    let n = 0;
    for (const doc of s[col]) { put(col, doc); done++; if (++n % 6 === 0) { await settle(); busy('Adding the sample chain…', done / total); } } // small batches, so shared storage is not flooded
    await settle();
  }
  memo.set('me', s.people[1].id);
  busy('');
}
export async function addStarters() {
  const have = new Set(store.data.templates.map(t => t.name));
  starters().filter(t => !have.has(t.name)).forEach(t => put('templates', t));
}
export const hasSample = () => COLLECTIONS.some(c => store.data[c].some(x => x.sample));
export async function removeSample() {
  busy('Removing the sample chain…');
  for (const col of COLLECTIONS) {
    let n = 0;
    for (const x of store.data[col].filter(x => x.sample)) { remove(col, x.id); if (++n % 6 === 0) await settle(); }
    await settle();
  }
  busy('');
  toast('Sample data removed');
}
