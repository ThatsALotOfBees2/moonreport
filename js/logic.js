// Pure rules: scoring, corrective tasks, recurring visits, dashboard numbers.
// Nothing here touches the page or storage, so tests can run it directly.

export const DAY = 86400000;
export const PASS_MARK = 80;

export const uid = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(8)), b => (b % 36).toString(36)).join('') +
  Date.now().toString(36).slice(-4);

/* ---------- dates (always local, never UTC) ---------- */
export const dayKey = t => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const fromKey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (t, n) => { const d = new Date(t); d.setDate(d.getDate() + n); return d; };
export const startOfDay = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d; };
export const startOfWeek = t => { const d = startOfDay(t); return addDays(d, -((d.getDay() + 6) % 7)); };

/* ---------- questions ---------- */
export const TYPES = {
  check: 'Pass / fail',
  rating: 'Rating 1 to 5',
  number: 'Number in a range',
  text: 'Written answer',
  photo: 'Photo'
};
export const isScored = q => q.type === 'check' || q.type === 'rating' || q.type === 'number';

const hasPhoto = a => (a?.photos?.length || 0) > 0;

export function answered(q, a) {
  if (!a) return false;
  if (a.na) return true;
  if (q.type === 'photo') return hasPhoto(a);
  if (q.type === 'text') return !!String(a.v ?? '').trim();
  if (q.type === 'number') return a.v !== '' && a.v != null && Number.isFinite(Number(a.v));
  return a.v != null;
}

// Share of the points earned, 0 to 1. null = not part of the score.
export function earned(q, a) {
  if (!isScored(q) || !answered(q, a) || a.na) return null;
  if (q.type === 'check') return a.v === 'pass' ? 1 : 0;
  if (q.type === 'rating') return Number(a.v) / 5;
  const n = Number(a.v);
  const low = q.min === '' || q.min == null ? -Infinity : Number(q.min);
  const high = q.max === '' || q.max == null ? Infinity : Number(q.max);
  return n >= low && n <= high ? 1 : 0;
}

export function verdict(q, a) {
  if (!answered(q, a)) return null;
  if (a.na) return 'na';
  const e = earned(q, a);
  if (e == null) return 'info';
  return q.type === 'rating' ? (Number(a.v) <= 2 ? 'fail' : 'pass') : e === 1 ? 'pass' : 'fail';
}

export function needsPhoto(q, a) {
  if (a?.na || hasPhoto(a)) return false;
  return q.photo === 'always' || (q.photo === 'fail' && verdict(q, a) === 'fail');
}

export const questionsOf = x => (x.sections || []).flatMap(s => s.questions || []);

export function scoreAudit(audit, { photos = true } = {}) {
  const answers = audit.answers || {};
  let points = 0, max = 0, done = 0, total = 0, critical = 0;
  const fails = [], missing = [], sections = [];
  for (const s of audit.sections || []) {
    let sp = 0, sm = 0, sf = 0;
    for (const q of s.questions || []) {
      const a = answers[q.id];
      total++;
      const photoOnly = q.type === 'photo' && !photos;
      const ok = photoOnly || (answered(q, a) && !(photos && needsPhoto(q, a)));
      if (ok) done++; else missing.push(q.id);
      const e = earned(q, a);
      if (e != null) { const w = Number(q.weight) || 1; sp += e * w; sm += w; }
      if (verdict(q, a) === 'fail') { fails.push({ ...q, section: s.title, answer: a }); sf++; if (q.critical) critical++; }
    }
    points += sp; max += sm;
    sections.push({ id: s.id, title: s.title, score: sm ? Math.round(sp / sm * 100) : null, fails: sf });
  }
  const score = max ? Math.round(points / max * 100) : null;
  const passed = score == null ? critical === 0 : score >= (audit.passMark ?? PASS_MARK) && critical === 0;
  return { score, points, max, done, total, critical, fails, missing, sections, passed };
}

/* ---------- corrective tasks ---------- */
// How many finished audits in a row, before this one, failed the same check at the same place.
export function repeatCount(questionId, audit, audits) {
  const before = audits
    .filter(x => x.status === 'done' && x.id !== audit.id && x.locationId === audit.locationId &&
      x.templateId === audit.templateId && x.doneAt < (audit.doneAt || Infinity))
    .sort((a, b) => b.doneAt - a.doneAt);
  let n = 0;
  for (const x of before) {
    const q = questionsOf(x).find(q => q.id === questionId);
    if (!q || verdict(q, x.answers?.[questionId]) !== 'fail') break;
    n++;
  }
  return n;
}

export function draftTasks(audit, { locations = [], audits = [], now = Date.now() } = {}) {
  const place = locations.find(l => l.id === audit.locationId);
  return scoreAudit(audit).fails.map(q => {
    const repeat = repeatCount(q.id, audit, audits);
    const priority = q.critical ? 'high' : repeat ? 'high' : 'normal';
    return {
      kind: 'task', title: q.text, detail: q.answer.note || '', locationId: audit.locationId,
      personId: place?.managerId || '', priority, status: 'open',
      due: dayKey(addDays(now, q.critical ? 1 : 3)), needPhoto: true,
      photos: q.answer.photos || [], proof: [], auditId: audit.id, questionId: q.id, repeat
    };
  });
}

export const isOpen = t => t.status !== 'done';
export const isOverdue = (t, now = Date.now()) => isOpen(t) && !!t.due && t.due < dayKey(now);

/* ---------- recurring visits ---------- */
export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export function planPeriod(plan, now = Date.now()) {
  const today = startOfDay(now);
  if (plan.freq === 'daily') return { start: today, end: addDays(today, 1), due: today };
  if (plan.freq === 'weekly') {
    const start = startOfWeek(today);
    return { start, end: addDays(start, 7), due: addDays(start, Number(plan.weekday) || 0) };
  }
  const start = new Date(today.getFullYear(), today.getMonth(), 1);
  const end = new Date(today.getFullYear(), today.getMonth() + 1, 1);
  const last = addDays(end, -1).getDate();
  return { start, end, due: new Date(today.getFullYear(), today.getMonth(), Math.min(Number(plan.day) || 1, last)) };
}

export function planStatus(plan, audits, now = Date.now()) {
  const { start, end, due } = planPeriod(plan, now);
  const same = audits.filter(a => a.templateId === plan.templateId && a.locationId === plan.locationId);
  const audit = same.find(a => a.status === 'done' && a.doneAt >= +start && a.doneAt < +end);
  const draft = same.find(a => a.status === 'draft');
  const today = +startOfDay(now);
  const state = audit ? 'done' : +due < today ? 'late' : +due === today ? 'today' : 'upcoming';
  return { state, due: dayKey(due), audit, draft };
}

/* ---------- dashboard ---------- */
const avg = xs => xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null;

export function overview({ audits, tasks, locations }, { days = 30, locationId = '', now = Date.now() } = {}) {
  const at = x => !locationId || x.locationId === locationId;
  const from = +addDays(startOfDay(now), -days + 1), before = +addDays(from, -days);
  const done = audits.filter(a => a.status === 'done' && a.score != null && at(a));
  const cur = done.filter(a => a.doneAt >= from), prev = done.filter(a => a.doneAt >= before && a.doneAt < from);
  const mine = tasks.filter(at), open = mine.filter(isOpen);
  const closed = mine.filter(t => t.status === 'done' && t.doneAt >= from);
  const onTime = closed.filter(t => !t.due || dayKey(t.doneAt) <= t.due);

  const weeks = [];
  for (let s = startOfWeek(from); +s <= now; s = addDays(s, 7)) {
    const end = +addDays(s, 7), xs = done.filter(a => a.doneAt >= Math.max(+s, from) && a.doneAt < end);
    weeks.push({ start: dayKey(s), score: avg(xs.map(a => a.score)), count: xs.length });
  }

  const places = locations.filter(l => !locationId || l.id === locationId).map(l => {
    const xs = cur.filter(a => a.locationId === l.id);
    return {
      id: l.id, name: l.name, score: avg(xs.map(a => a.score)), count: xs.length,
      open: open.filter(t => t.locationId === l.id).length,
      overdue: open.filter(t => t.locationId === l.id && isOverdue(t, now)).length
    };
  }).sort((a, b) => (a.score ?? 999) - (b.score ?? 999) || a.name.localeCompare(b.name));

  const failed = new Map();
  for (const a of cur) for (const q of scoreAudit(a).fails) {
    const f = failed.get(q.id) || { id: q.id, text: q.text, count: 0, places: new Set() };
    f.count++; f.places.add(a.locationId); failed.set(q.id, f);
  }

  return {
    score: avg(cur.map(a => a.score)), prevScore: avg(prev.map(a => a.score)),
    audits: cur.length, prevAudits: prev.length,
    open: open.length, overdue: open.filter(t => isOverdue(t, now)),
    review: open.filter(t => t.status === 'review'),
    closed: closed.length, onTime: closed.length ? Math.round(onTime.length / closed.length * 100) : null,
    weeks, places,
    topFails: [...failed.values()].map(f => ({ ...f, places: f.places.size })).sort((a, b) => b.count - a.count).slice(0, 6)
  };
}

/* ---------- spreadsheet export ---------- */
export function csv(rows) {
  const cell = v => {
    let s = v == null ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s; // stop spreadsheets running it as a formula
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  return '\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n');
}
