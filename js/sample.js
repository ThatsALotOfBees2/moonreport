// Made-up chain so people can click around before adding their own. Only loaded when asked for;
// every record is marked sample:true so it can all be removed again in one go.
import { starters } from './templates.js';
import { uid, dayKey, addDays, startOfDay, scoreAudit, questionsOf, draftTasks, DAY } from './logic.js';

function rng(seed) { return () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296; }

export function sample(now = Date.now()) {
  const r = rng(42), tag = x => ({ ...x, sample: true });
  const person = (name, role) => tag({ id: uid(), name, role });
  const people = [person('Ana Kovač', 'admin'), person('Marko Ilić', 'area'), person('Lejla Hadžić', 'store'), person('Tomas Berg', 'store'), person('Nina Petrović', 'store'), person('Sam Okafor', 'store')];
  const [, area, a, b, c, d] = people;
  const place = (name, address, manager, quality, slope) => ({ doc: tag({ id: uid(), name, address, kind: 'Bakery café', managerId: manager.id }), quality, slope });
  const places = [
    place('Riverside', '12 Quay Street', a, .97, 0), place('Old Town', '3 Clock Square', b, .93, .002), place('Station', 'Central Station, hall B', c, .78, .012),
    place('Harbour', '41 Dock Road', d, .66, -.006), place('Market Hall', 'Stall 18', a, .90, 0), place('University', '7 Library Walk', b, .84, .008)];
  const templates = starters().map(tag), [visit, food, opening] = templates;
  const locations = places.map(p => p.doc), audits = [], tasks = [];

  const answer = (q, good) => {
    const ok = r() < good;
    if (q.type === 'rating') return { v: ok ? (r() < .6 ? 5 : 4) : (r() < .5 ? 3 : 2) };
    if (q.type === 'number') {
      const lo = q.min === '' ? Number(q.max) - 4 : Number(q.min), hi = q.max === '' ? Number(q.min) + 8 : Number(q.max);
      return { v: String(Math.round((ok ? lo + (hi - lo) * r() : q.max === '' ? lo - 4 : hi + 3) * 10) / 10) };
    }
    if (q.type === 'text') return { v: ['Keep the front display full after lunch.', 'Price labels on the new range.', 'Tidy the back room before Friday’s delivery.'][Math.floor(r() * 3)] };
    if (q.type === 'photo') return { na: true };
    return { v: ok ? 'pass' : 'fail', ...(ok ? {} : { note: ['Seen at the visit, told the shift lead.', 'Same corner as last time.', 'Fixed part of it on the spot.', ''][Math.floor(r() * 4)] }) };
  };
  // A couple of checks that keep going wrong, so there is a pattern to find.
  const sticky = q => /price label|off the floor/.test(q.text) ? .72 : q.critical ? 1.12 : 1;

  for (let week = 8; week >= 0; week--) for (const [i, p] of places.entries()) {
    const t = (week + i) % 3 === 0 ? food : visit;
    const at = +startOfDay(now) - (week * 7 + (i % 4) + 1) * DAY + (9 + i) * 3600000;
    const good = Math.min(.99, p.quality + p.slope * (8 - week));
    const answers = Object.fromEntries(questionsOf(t).map(q => [q.id, answer(q, Math.min(.995, good * sticky(q)))]));
    const audit = tag({ id: uid(), templateId: t.id, templateName: t.name, passMark: t.passMark, sections: t.sections, locationId: p.doc.id, personId: area.id, status: 'done', startedAt: at - 1500000, doneAt: at, answers });
    const s = scoreAudit(audit, { photos: false });
    Object.assign(audit, { score: s.score, passed: s.passed, failed: s.fails.length });
    for (const task of draftTasks(audit, { locations, audits, now: at })) {
      const age = (now - at) / DAY, closed = age > 9 || r() < (age > 4 ? .7 : .3);
      const doneAt = Math.min(now - 3600000, at + (1 + r() * 3.4) * DAY);
      const status = closed ? 'done' : ['open', 'open', 'doing', 'review'][Math.floor(r() * 4)];
      tasks.push(tag({ ...task, id: uid(), createdAt: at, status, needPhoto: false, ...(closed ? { doneAt } : {}),
        log: [{ at, personId: area.id, text: 'Created from the audit' }, ...(closed ? [{ at: doneAt, personId: task.personId, text: 'Marked as done' }] : [])] }));
    }
    audits.push(audit);
  }
  const repair = (title, detail, i, category, priority, status, due, vendor = '') => tasks.push(tag({
    id: uid(), kind: 'repair', title, detail, category, priority, status, vendor, locationId: locations[i].id, personId: places[i].doc.managerId, due: dayKey(addDays(now, due)),
    needPhoto: false, photos: [], proof: [], createdAt: now - (3 + i) * DAY, log: [{ at: now - (3 + i) * DAY, personId: places[i].doc.managerId, text: 'Reported' }] }));
  repair('Oven 2 trips the fuse', 'Happens when both ovens are on. Using oven 1 only for now.', 3, 'Equipment', 'high', 'open', -1);
  repair('Front door closes too hard', 'Closer needs adjusting.', 1, 'Building', 'normal', 'doing', 2, 'Door contractor');
  repair('Two ceiling lights out', 'Above the seating by the window.', 2, 'Lighting', 'low', 'open', 5);

  const plan = (t, i, o) => tag({ id: uid(), templateId: t.id, locationId: locations[i].id, personId: t === opening ? places[i].doc.managerId : area.id, ...o });
  const today = (new Date(now).getDay() + 6) % 7;
  const plans = [plan(visit, 3, { freq: 'weekly', weekday: today }), plan(food, 2, { freq: 'weekly', weekday: Math.min(6, today + 1) }), plan(opening, 0, { freq: 'daily' }), plan(opening, 4, { freq: 'daily' }), plan(food, 1, { freq: 'monthly', day: 28 })];
  return { people, locations, templates, audits, tasks, plans };
}
