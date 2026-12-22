// Shared pieces: icons, tags, dialogs, form fields, photos, charts, dates.
import { html, useState, useEffect, useRef, useLayoutEffect } from '../vendor/preact-htm.js';
import { store, addPhoto, photoUrl, put, remove, nameOf } from './store.js';
import { fromKey, dayKey, isOverdue, addDays } from './logic.js';
export { html, useState, useEffect, useRef };

const ICONS = {
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', audit: 'M9 4h6v3H9zM15 5h4v16H5V5h4M8.5 14l2.5 2.5 4.5-5', task: 'M4 6l1.5 1.5L8 5M4 12l1.5 1.5L8 11M4 18l1.5 1.5L8 17M11 6.500h9M11 12.500h9M11 18.500h9',
  repair: 'M14.500 6.500a4 4 0 0 1 5-1l-2.700 2.700 1.800 1.800 2.700-2.700a4 4 0 0 1-5.300 5.200L8.500 20 5 16.500l7.500-7.500a4 4 0 0 1 2-2.500z', list: 'M5 4h14v16H5zM8.500 9h7M8.500 13h7M8.500 17h4',
  place: 'M12 21s7-6.300 7-11.500A7 7 0 0 0 5 9.500C5 14.700 12 21 12 21zM12 12a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z', people: 'M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM2.500 20c0-3.600 2.900-6 6.500-6s6.500 2.400 6.500 6M16 4.300a3.500 3.500 0 0 1 0 6.400M18 14.300c2.100.8 3.500 2.800 3.500 5.700',
  calendar: 'M4 6h16v14H4zM4 10.500h16M8 3.500V8M16 3.500V8', more: 'M5 12h.01M12 12h.01M19 12h.01', plus: 'M12 5v14M5 12h14', check: 'M5 12.500l4.500 4.500L19 7.500', cross: 'M6 6l12 12M18 6L6 18',
  camera: 'M4 8h4l1.500-2.500h5L16 8h4v11H4zM12 16.500a3.200 3.200 0 1 0 0-6.400 3.200 3.200 0 0 0 0 6.400z', note: 'M5 5h14v10l-4 4H5zM15 19v-4h4', clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5.500l3.500 2', alert: 'M12 4l9.500 16h-19zM12 10v4.500M12 17.300v.01',
  back: 'M14.500 5.500L8 12l6.500 6.500', next: 'M9.500 5.500L16 12l-6.500 6.500', up: 'M6 14.500l6-6 6 6', down: 'M6 9.500l6 6 6-6', copy: 'M9 9h11v11H9zM5 15H4V4h11v1', trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13', edit: 'M5 19l1-4L16 5l3 3L9 18z', save: 'M12 4v11M7.500 11L12 15.500 16.500 11M5 19.500h14', repeat: 'M5 10a7 7 0 0 1 12.500-2.500L19 9M19 4.500V9h-4.500M19 14a7 7 0 0 1-12.500 2.500L5 15M5 19.500V15h4.500'
};
export const Icon = ({ n, s = 20 }) => html`<svg class="i" width=${s} height=${s} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width=${n === 'more' ? 3.4 : 1.9} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d=${ICONS[n]} /></svg>`;

/* ---------- dates ---------- */
const f = o => new Intl.DateTimeFormat('en-GB', o);
const short = f({ day: 'numeric', month: 'short' }), long = f({ weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }), time = f({ hour: '2-digit', minute: '2-digit' });
const asDate = x => typeof x === 'string' ? fromKey(x) : new Date(x);
export const day = x => x ? short.format(asDate(x)) : '';
export const longDay = x => x ? long.format(asDate(x)) : '';
export const clock = x => time.format(new Date(x));
export const dueText = k => {
  if (!k) return 'No due date';
  const n = Math.round((fromKey(k) - fromKey(dayKey(Date.now()))) / 86400000);
  return n === 0 ? 'Due today' : n === 1 ? 'Due tomorrow' : n === -1 ? '1 day late' : n < 0 ? `${-n} days late` : n < 7 ? `Due in ${n} days` : `Due ${day(k)}`;
};
export const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;

/* ---------- who is using it (kept on this device) ---------- */
export const memo = { get: k => { try { return localStorage.getItem('mr-' + k) || ''; } catch { return ''; } }, set: (k, v) => { try { localStorage.setItem('mr-' + k, v); } catch { /* private window */ } } };
export const me = () => store.data.people.find(p => p.id === memo.get('me')) || store.data.people[0];
export const ROLES = { admin: 'Head office', area: 'Area manager', store: 'Store team' };

/* ---------- small parts ---------- */
export const go = hash => { location.hash = hash; };
export const Status = ({ tone, icon, children }) => html`<span class=${'status ' + tone}>${icon && html`<${Icon} n=${icon} s=${15} />`}${children}</span>`;
export const Result = ({ audit }) => audit.status === 'draft' ? html`<${Status} tone="wait" icon="clock">In progress<//>`
  : audit.passed ? html`<${Status} tone="good" icon="check">Passed<//>` : html`<${Status} tone="bad" icon="cross">Failed<//>`;
export const Tag = ({ score, name, sub, href, big, low }) => {
  const body = html`<b>${score == null ? '–' : score}${score != null && html`<sup>%</sup>`}</b>${name && html`<span>${name}</span>`}${sub && html`<small>${sub}</small>`}`;
  const c = 'tag' + (big ? ' big' : '') + (low ? ' low' : '') + (score == null ? ' none' : '');
  return href ? html`<a class=${c} href=${href}>${body}</a>` : html`<div class=${c}>${body}</div>`;
};
export const Empty = ({ icon, title, children }) => html`<div class="empty"><${Icon} n=${icon} s=${34} /><h2>${title}</h2>${children}</div>`;
export const Head = ({ title, back, children, sub }) => html`<header class="head">${back && html`<a class="iconbtn" href=${back} aria-label="Back"><${Icon} n="back" /></a>`}<div><h1>${title}</h1>${sub && html`<p>${sub}</p>`}</div><div class="actions">${children}</div></header>`;
export const Seg = ({ value, options, onChange, label }) => html`<div class="seg" role="group" aria-label=${label}>${options.map(([v, t, n]) => html`<button type="button" aria-pressed=${v === value} onClick=${() => onChange(v)}>${t}${n != null && html` <i>${n}</i>`}</button>`)}</div>`;

/* ---------- form fields ---------- */
export const Field = ({ id, label, hint, children }) => html`<div class="field"><label for=${id}>${label}</label>${children}${hint && html`<small>${hint}</small>`}</div>`;
export const Text = ({ id, label, hint, value, onInput, area, ...rest }) => html`<${Field} id=${id} label=${label} hint=${hint}>${area
  ? html`<textarea id=${id} rows="3" value=${value} onInput=${e => onInput(e.target.value)} ...${rest}></textarea>`
  : html`<input id=${id} value=${value} onInput=${e => onInput(e.target.value)} ...${rest} />`}<//>`;
export const Select = ({ id, label, hint, value, onChange, options, none }) => {
  const s = html`<select id=${id} value=${value || ''} aria-label=${hint === false ? label : undefined} onChange=${e => onChange(e.target.value)}>${none != null && html`<option value="">${none}</option>`}${options.map(([v, t]) => html`<option value=${v} selected=${v === value}>${t}</option>`)}</select>`;
  return hint === false ? s : html`<${Field} id=${id} label=${label} hint=${hint}>${s}<//>`;
};
export const Tick = ({ id, label, checked, onChange }) => html`<label class="tick" for=${id}><input type="checkbox" id=${id} checked=${checked} onChange=${e => onChange(e.target.checked)} /><span>${label}</span></label>`;
export const options = col => [...store.data[col]].sort((a, b) => a.name.localeCompare(b.name)).map(x => [x.id, x.name]);

// Form state that survives the page reloading under it, until it is saved or closed.
export function useDraft(key, initial) {
  const k = 'mr-draft-' + key;
  const [v, set] = useState(() => { try { return JSON.parse(sessionStorage.getItem(k)) || initial; } catch { return initial; } });
  return [v, patch => set(old => { const next = { ...old, ...patch }; try { sessionStorage.setItem(k, JSON.stringify(next)); } catch { /* full or blocked */ } return next; }),
    () => { try { sessionStorage.removeItem(k); } catch { /* blocked */ } }];
}

/* ---------- dialog and toast ---------- */
export function Dialog({ title, onClose, onSubmit, submit = 'Save', danger, children, extra }) {
  const ref = useRef(), [problem, setProblem] = useState('');
  useEffect(() => { ref.current.showModal(); }, []);
  const send = e => { e.preventDefault(); const p = onSubmit(); if (typeof p === 'string') setProblem(p); };
  return html`<dialog ref=${ref} onCancel=${e => { e.preventDefault(); onClose(); }} aria-label=${title}><form onSubmit=${send} noValidate>
    <header><h2>${title}</h2><button type="button" class="iconbtn" aria-label="Close" onClick=${onClose}><${Icon} n="cross" /></button></header>
    <div class="body">${children}</div>${problem && html`<p class="problem" role="alert">${problem}</p>`}
    <footer>${extra}<button type="button" class="btn" onClick=${onClose}>Cancel</button><button class=${'btn ' + (danger ? 'danger' : 'primary')}>${submit}</button></footer></form></dialog>`;
}
let showToast = () => {};
export const toast = (text, undo) => showToast({ text, undo, key: Math.random() });
export function Toast() {
  const [t, set] = useState(null); showToast = set;
  useEffect(() => { if (!t) return; const id = setTimeout(() => set(null), t.undo ? 8000 : 4000); return () => clearTimeout(id); }, [t]);
  return html`<div class="toast" role="status">${t && html`<p><span>${t.text}</span>${t.undo && html`<button onClick=${() => { t.undo(); set(null); }}>Undo</button>`}</p>`}</div>`;
}
export const removeWithUndo = (col, doc, what) => { remove(col, doc.id); toast(`${what} deleted`, () => put(col, doc)); };

/* ---------- photos ---------- */
export function Photo({ id, onRemove }) {
  const [url, set] = useState('');
  useEffect(() => { let on = true; photoUrl(id).then(u => on && set(u || 'gone')); return () => { on = false; }; }, [id]);
  return html`<figure class="photo">${url === 'gone' ? html`<span>Photo not on this device</span>` : url && html`<a href=${url} target="_blank" rel="noopener"><img src=${url} alt="Attached photo" /></a>`}${onRemove && html`<button type="button" aria-label="Remove photo" onClick=${onRemove}><${Icon} n="cross" s=${16} /></button>`}</figure>`;
}
export function Photos({ id, value = [], onChange, label = 'Add photo', need }) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState(''), live = useRef(value); live.current = value;
  if (!store.photos && !value.length) return null;
  const pick = async e => {
    const files = [...e.target.files]; e.target.value = ''; setErr(''); setBusy(true);
    for (const file of files) { try { const p = await addPhoto(file); live.current = [...live.current, p]; onChange(live.current); } catch (x) { setErr(x.message); } }
    setBusy(false);
  };
  return html`<div class="photos">${value.map(p => html`<${Photo} key=${p} id=${p} onRemove=${onChange && (() => onChange(value.filter(x => x !== p)))} />`)}
    ${onChange && store.photos && html`<label class=${'btn small' + (need && !value.length ? ' need' : '')} for=${id}><${Icon} n="camera" s=${18} />${busy ? 'Adding…' : label}<input id=${id} type="file" accept="image/*" multiple hidden disabled=${busy} onChange=${pick} /></label>`}
    ${err && html`<p class="problem" role="alert">${err}</p>`}</div>`;
}

/* ---------- score over time ---------- */
export function ScoreLine({ points, mark = 80, label = p => 'Week of ' + day(p.start), caption }) {
  const box = useRef(), [w, setW] = useState(0), [at, setAt] = useState(null);
  useLayoutEffect(() => { const ro = new ResizeObserver(() => setW(box.current?.clientWidth || 0)); ro.observe(box.current); return () => ro.disconnect(); }, []);
  const seen = points.map((p, i) => ({ ...p, i })).filter(p => p.score != null);
  const H = 220, L = 34, R = 54, T = 14, B = 28;
  const low = Math.min(60, Math.floor((Math.min(...seen.map(p => p.score), 100) - 5) / 10) * 10);
  const x = i => points.length < 2 ? (L + w - R) / 2 : L + i * (w - L - R) / (points.length - 1), y = s => T + (100 - s) * (H - T - B) / (100 - low);
  const ticks = [low, (low + 100) / 2, 100].map(Math.round), last = seen.at(-1), step = Math.ceil(points.length / Math.max(2, Math.floor((w - L - R) / 70)));
  const move = e => { const px = e.clientX - box.current.getBoundingClientRect().left; setAt(seen.reduce((a, b) => Math.abs(x(b.i) - px) < Math.abs(x(a.i) - px) ? b : a, seen[0])); };
  const key = e => { const n = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!n) return; e.preventDefault(); const j = at ? seen.findIndex(p => p.i === at.i) + n : seen.length - 1; setAt(seen[Math.max(0, Math.min(seen.length - 1, j))]); };
  return html`<div class="chart" ref=${box}>${!seen.length ? html`<p class="quiet">No finished audits in this period yet.</p>` : w > 0 && html`
    <svg width=${w} height=${H} role="img" tabindex="0" aria-label=${`${caption}. Latest ${last.score}%.`} onPointerMove=${move} onPointerDown=${move} onPointerLeave=${() => setAt(null)} onKeyDown=${key} onBlur=${() => setAt(null)}>
      ${ticks.map(t => html`<line class="grid" x1=${L} x2=${w - R} y1=${y(t)} y2=${y(t)} /><text x=${L - 8} y=${y(t) + 4} text-anchor="end">${t}</text>`)}
      ${mark && html`<line class="mark" x1=${L} x2=${w - R} y1=${y(mark)} y2=${y(mark)} /><text x=${w - R + 6} y=${y(mark) + 4}>Pass ${mark}</text>`}
      ${points.map((p, i) => i % step === 0 && html`<text x=${x(i)} y=${H - 8} text-anchor="middle">${day(p.start || p.doneAt)}</text>`)}
      ${at && html`<line class="cross" x1=${x(at.i)} x2=${x(at.i)} y1=${T} y2=${H - B} />`}
      <polyline class="line" points=${seen.map(p => `${x(p.i)},${y(p.score)}`).join(' ')} />
      ${seen.map(p => html`<circle class="dot" cx=${x(p.i)} cy=${y(p.score)} r=${at?.i === p.i ? 6 : 4.5} />`)}
      ${Math.abs(y(last.score) - y(mark)) > 15 || last.i !== points.length - 1 ? html`<text class="end" x=${x(last.i) + 9} y=${y(last.score) + 5}>${last.score}%</text>` : html`<text class="end" x=${x(last.i)} y=${y(last.score) - 11} text-anchor="middle">${last.score}%</text>`}
    </svg>
    ${at && html`<div class="tip" style=${`left:${Math.max(70, Math.min(w - 70, x(at.i)))}px;top:${Math.max(0, y(at.score) - 62)}px`}><b>${at.score}%</b><span>${label(at)}${at.count != null ? `, ${plural(at.count, 'audit')}` : ''}</span></div>`}`}</div>`;
}
