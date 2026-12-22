import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../js/logic.js';

const q = (id, o = {}) => ({ id, text: id, type: 'check', weight: 1, photo: 'none', ...o });
const audit = (questions, answers, o = {}) => ({ id: 'a1', templateId: 't', locationId: 'l', passMark: 80, status: 'done', doneAt: 1000, sections: [{ id: 's', title: 'S', questions }], answers, ...o });

test('N/A stays out of the score', () => {
  const r = L.scoreAudit(audit([q('a'), q('b'), q('c')], { a: { v: 'pass' }, b: { v: 'fail' }, c: { na: true } }));
  assert.equal(r.score, 50); assert.equal(r.done, 3); assert.equal(r.fails.length, 1);
});
test('weights and ratings count', () => {
  const r = L.scoreAudit(audit([q('a', { weight: 3 }), q('b', { type: 'rating' })], { a: { v: 'pass' }, b: { v: 2 } }));
  assert.equal(r.score, 85); assert.equal(r.fails[0].id, 'b');
});
test('a critical failure fails the audit whatever the score', () => {
  const qs = [q('x', { critical: true }), ...Array.from({ length: 19 }, (_, i) => q('p' + i))];
  const ans = Object.fromEntries(qs.map(x => [x.id, { v: x.id === 'x' ? 'fail' : 'pass' }]));
  const r = L.scoreAudit(audit(qs, ans));
  assert.equal(r.score, 95); assert.equal(r.passed, false);
});
test('numbers check the range, with open ends, and zero is an answer', () => {
  const f = q('f', { type: 'number', min: 0, max: 5 });
  assert.equal(L.verdict(f, { v: '0' }), 'pass'); assert.equal(L.verdict(f, { v: '5.1' }), 'fail');
  assert.equal(L.verdict(f, { v: '' }), null);
  assert.equal(L.verdict(q('f', { type: 'number', min: '', max: -18 }), { v: '-20' }), 'pass');
});
test('a failed check that wants a photo is unfinished until it has one', () => {
  const qs = [q('a', { photo: 'fail' })];
  assert.deepEqual(L.scoreAudit(audit(qs, { a: { v: 'fail' } })).missing, ['a']);
  assert.deepEqual(L.scoreAudit(audit(qs, { a: { v: 'fail', photos: ['p'] } })).missing, []);
  assert.deepEqual(L.scoreAudit(audit(qs, { a: { v: 'pass' } })).missing, []);
  assert.deepEqual(L.scoreAudit(audit(qs, { a: { v: 'fail' } }), { photos: false }).missing, []);
});
test('failures become tasks; critical ones are due sooner; repeats are counted', () => {
  const now = +new Date(2026, 11, 22, 10);
  const qs = [q('a'), q('b', { critical: true })], bad = { a: { v: 'fail', note: 'dusty' }, b: { v: 'fail' } };
  const old = [1, 2].map(n => audit(qs, { a: { v: 'fail' }, b: { v: 'pass' } }, { id: 'o' + n, doneAt: n }));
  const t = L.draftTasks(audit(qs, bad, { doneAt: now }), { locations: [{ id: 'l', managerId: 'm' }], audits: old, now });
  assert.equal(t.length, 2);
  assert.deepEqual([t[0].repeat, t[0].due, t[0].personId, t[0].detail], [2, '2026-12-25', 'm', 'dusty']);
  assert.deepEqual([t[1].repeat, t[1].due, t[1].priority], [0, '2026-12-23', 'high']);
});
test('recurring visits: due, late, done, and short months', () => {
  const tue = +new Date(2026, 11, 22, 9), plan = { templateId: 't', locationId: 'l', freq: 'weekly', weekday: 1 };
  assert.equal(L.planStatus(plan, [], tue).state, 'today');
  assert.equal(L.planStatus({ ...plan, weekday: 0 }, [], tue).state, 'late');
  assert.equal(L.planStatus({ ...plan, weekday: 6 }, [], tue).state, 'upcoming');
  assert.equal(L.planStatus(plan, [audit([], {}, { doneAt: tue })], tue).state, 'done');
  assert.equal(L.planStatus(plan, [audit([], {}, { doneAt: tue - 8 * L.DAY })], tue).state, 'today');
  assert.equal(L.planStatus({ ...plan, freq: 'monthly', day: 31 }, [], +new Date(2026, 1, 10)).due, '2026-02-28');
});
test('overview: averages, overdue and ranking', () => {
  const now = +new Date(2026, 11, 22, 12), mk = (id, l, score, ago) => ({ ...audit([], {}), id, locationId: l, score, doneAt: now - ago * L.DAY });
  const o = L.overview({
    audits: [mk('1', 'x', 90, 1), mk('2', 'y', 60, 2), mk('3', 'x', 50, 40), { ...mk('4', 'x', 10, 1), status: 'draft' }],
    tasks: [{ status: 'open', due: '2026-12-21', locationId: 'x' }, { status: 'open', due: '2026-12-22', locationId: 'x' }, { status: 'done', due: '2026-12-20', doneAt: now, locationId: 'x' }],
    locations: [{ id: 'x', name: 'X' }, { id: 'y', name: 'Y' }]
  }, { days: 30, now });
  assert.equal(o.score, 75); assert.equal(o.prevScore, 50); assert.equal(o.overdue.length, 1); assert.equal(o.open, 2);
  assert.equal(o.onTime, 0); assert.deepEqual(o.places.map(p => p.id), ['y', 'x']);
});
test('csv quotes and defuses formulas but keeps numbers', () => {
  assert.equal(L.csv([['a,b', '=1+1', -5, 'say "hi"']]), '\ufeff"a,b",\'=1+1,-5,"say ""hi"""');
});
