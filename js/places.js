import { html, useState, Head, Icon, Select, Dialog, Empty, Text, Status, Result, Tag, ScoreLine, useDraft, options, day, longDay, dueText, plural, ROLES, memo, me, go, toast, removeWithUndo } from './ui.js';
import { store, find, put, nameOf } from './store.js';
import { uid, overview, planStatus, isOpen, isOverdue, WEEKDAYS, PASS_MARK } from './logic.js';
import { StartAudit, TaskState, Gone } from './audits.js';

/* ---------- locations ---------- */
function PlaceForm({ place, onClose }) {
  const [v, set, clear] = useDraft('place-' + (place?.id || 'new'), place || { name: '', address: '', kind: '', managerId: '' }), close = () => { clear(); onClose(); };
  return html`<${Dialog} title=${place ? 'Edit location' : 'Add a location'} onClose=${close} onSubmit=${() => { if (!v.name.trim()) return 'Give the location a name.'; put('locations', { ...v, id: place?.id || uid(), name: v.name.trim() }); close(); toast('Location saved'); }}>
    <${Text} id="pl-name" label="Name" value=${v.name} onInput=${x => set({ name: x })} /><${Text} id="pl-addr" label="Address" value=${v.address} onInput=${x => set({ address: x })} />
    <div class="two"><${Text} id="pl-kind" label="Type" placeholder="Shop, café, kiosk" value=${v.kind} onInput=${x => set({ kind: x })} /><${Select} id="pl-boss" label="Manager" hint="Gets the tasks from failed checks" none="Nobody yet" value=${v.managerId} options=${options('people')} onChange=${x => set({ managerId: x })} /></div><//>`;
}
export function Locations() {
  const [adding, setAdding] = useState(false), o = overview(store.data, { days: 30 }), places = [...o.places].sort((a, b) => a.name.localeCompare(b.name));
  return html`<div class="in page"><${Head} title="Locations"><button class="btn primary" onClick=${() => setAdding(true)}><${Icon} n="plus" />Add a location</button><//>
    ${places.length ? html`<ul class="rows">${places.map(p => { const l = find('locations', p.id); return html`<li key=${p.id}><a href=${'#location-' + p.id}><strong class="pct">${p.score == null ? '–' : p.score + '%'}</strong><span><b>${p.name}</b><small>${[l.address, l.managerId && nameOf('people', l.managerId)].filter(Boolean).join(', ') || 'No address yet'}</small></span>${p.overdue ? html`<${Status} tone="bad" icon="alert">${p.overdue} late<//>` : html`<${Status} tone="quiet">${p.open} open<//>`}</a></li>`; })}</ul><p class="quiet">Scores are the average of the last 30 days.</p>`
      : html`<${Empty} icon="place" title="Add your first location"><p>A shop, café, kiosk or anywhere else you want to check.</p><button class="btn primary" onClick=${() => setAdding(true)}>Add a location</button><//>`}
    ${adding && html`<${PlaceForm} onClose=${() => setAdding(false)} />`}</div>`;
}
export function Location({ id }) {
  const l = find('locations', id), [editing, setEditing] = useState(false), [starting, setStarting] = useState(false);
  if (!l) return html`<${Gone} what="location" back="#locations" />`;
  const o = overview(store.data, { days: 90, locationId: id }), audits = store.data.audits.filter(a => a.locationId === id).sort((a, b) => (b.doneAt || b.startedAt) - (a.doneAt || a.startedAt));
  const tasks = store.data.tasks.filter(t => t.locationId === id && isOpen(t)).sort((a, b) => (a.due || '9').localeCompare(b.due || '9')), done = audits.filter(a => a.status === 'done' && a.score != null).slice(0, 12).reverse();
  return html`<section class="field-band slim"><div class="in"><${Head} back="#locations" title=${l.name} sub=${[l.kind, l.address, l.managerId && 'Manager: ' + nameOf('people', l.managerId)].filter(Boolean).join(', ')}>
      <button class="btn butter" onClick=${() => setStarting(true)}><${Icon} n="plus" />Start an audit</button><button class="iconbtn" aria-label="Edit location" title="Edit" onClick=${() => setEditing(true)}><${Icon} n="edit" /></button><button class="iconbtn" aria-label="Delete location" title="Delete" onClick=${() => { removeWithUndo('locations', l, 'Location'); go('locations'); }}><${Icon} n="trash" /></button><//>
    <div class="verdict"><${Tag} big score=${o.score} low=${o.score != null && o.score < PASS_MARK} name="90-day average" sub=${plural(o.audits, 'audit')} /></div></div></section>
  <div class="in page"><div class="cols"><section><h2>Score, last ${done.length || ''} audits</h2><${ScoreLine} points=${done} label=${p => `${p.templateName}, ${day(p.doneAt)}`} caption=${'Audit scores for ' + l.name} /></section>
      <section><h2>Open tasks and repairs</h2>${tasks.length ? html`<ul class="rows">${tasks.map(t => html`<li key=${t.id}><a href=${'#task-' + t.id}><span><b>${t.title}</b><small>${t.vendor || nameOf('people', t.personId, 'Nobody yet')}</small></span><${TaskState} t=${t} /></a></li>`)}</ul>` : html`<p class="quiet">Nothing open.</p>`}</section></div>
    <section><h2>Audits</h2>${audits.length ? html`<ul class="rows">${audits.slice(0, 20).map(a => html`<li key=${a.id}><a href=${(a.status === 'draft' ? '#run-' : '#audit-') + a.id}><strong class="pct">${a.status === 'done' && a.score != null ? a.score + '%' : '–'}</strong><span><b>${a.templateName}</b><small>${longDay(a.doneAt || a.startedAt)}, ${nameOf('people', a.personId)}</small></span><${Result} audit=${a} /></a></li>`)}</ul>` : html`<p class="quiet">Not audited yet.</p>`}</section></div>
  ${editing && html`<${PlaceForm} place=${l} onClose=${() => setEditing(false)} />`}${starting && html`<${StartAudit} locationId=${id} onClose=${() => setStarting(false)} />`}`;
}

/* ---------- people ---------- */
function PersonForm({ person, onClose }) {
  const [v, set, clear] = useDraft('person-' + (person?.id || 'new'), person || { name: '', role: 'store' }), close = () => { clear(); onClose(); };
  return html`<${Dialog} title=${person ? 'Edit person' : 'Add a person'} onClose=${close} onSubmit=${() => { if (!v.name.trim()) return 'Type a name.'; put('people', { ...v, id: person?.id || uid(), name: v.name.trim() }); close(); }}>
    <${Text} id="pe-name" label="Name" value=${v.name} onInput=${x => set({ name: x })} /><${Select} id="pe-role" label="Role" hint="Store team can fix tasks. Managers and head office also approve them." value=${v.role} options=${Object.entries(ROLES)} onChange=${x => set({ role: x })} /><//>`;
}
export function People() {
  const [form, setForm] = useState(null), list = [...store.data.people].sort((a, b) => a.name.localeCompare(b.name));
  return html`<div class="in page"><${Head} title="People"><button class="btn primary" onClick=${() => setForm({})}><${Icon} n="plus" />Add a person</button><//>
    ${list.length ? html`<ul class="rows">${list.map(p => { const mine = store.data.tasks.filter(t => t.personId === p.id && isOpen(t)), late = mine.filter(t => isOverdue(t)).length; return html`<li key=${p.id} class="with"><button onClick=${() => setForm(p)}><span><b>${p.name}</b><small>${ROLES[p.role]}</small></span>${late ? html`<${Status} tone="bad" icon="alert">${late} late<//>` : html`<${Status} tone="quiet">${mine.length} open<//>`}</button><button class="iconbtn" aria-label=${'Delete ' + p.name} title="Delete" onClick=${() => removeWithUndo('people', p, p.name)}><${Icon} n="trash" /></button></li>`; })}</ul>`
      : html`<${Empty} icon="people" title="Nobody here yet"><p>Add the people who do audits or fix things, so tasks have an owner.</p><button class="btn primary" onClick=${() => setForm({})}>Add a person</button><//>`}
    ${form && html`<${PersonForm} person=${form.id ? form : null} onClose=${() => setForm(null)} />`}</div>`;
}

/* ---------- schedule ---------- */
const often = p => p.freq === 'daily' ? 'Every day' : p.freq === 'weekly' ? `Every ${WEEKDAYS[p.weekday || 0]}` : `Monthly, on day ${p.day || 1}`;
function PlanForm({ plan, onClose }) {
  const [v, set, clear] = useDraft('plan-' + (plan?.id || 'new'), plan || { locationId: '', templateId: '', personId: '', freq: 'weekly', weekday: 0, day: 1 }), close = () => { clear(); onClose(); };
  return html`<${Dialog} title=${plan ? 'Edit visit' : 'Plan a visit'} onClose=${close} onSubmit=${() => { if (!v.locationId || !v.templateId) return 'Choose a location and a checklist.'; put('plans', { ...v, id: plan?.id || uid() }); close(); toast('Schedule saved'); }}>
    <${Select} id="pn-place" label="Location" none="Choose a location" value=${v.locationId} options=${options('locations')} onChange=${x => set({ locationId: x })} /><${Select} id="pn-list" label="Checklist" none="Choose a checklist" value=${v.templateId} options=${options('templates')} onChange=${x => set({ templateId: x })} /><${Select} id="pn-who" label="Who" none="Nobody yet" value=${v.personId} options=${options('people')} onChange=${x => set({ personId: x })} />
    <div class="two"><${Select} id="pn-freq" label="How often" value=${v.freq} options=${[['daily', 'Every day'], ['weekly', 'Every week'], ['monthly', 'Every month']]} onChange=${x => set({ freq: x })} />
      ${v.freq === 'weekly' && html`<${Select} id="pn-day" label="Day" value=${String(v.weekday)} options=${WEEKDAYS.map((d, i) => [String(i), d])} onChange=${x => set({ weekday: Number(x) })} />`}${v.freq === 'monthly' && html`<${Select} id="pn-date" label="Day of the month" value=${String(v.day)} options=${Array.from({ length: 31 }, (_, i) => [String(i + 1), String(i + 1)])} onChange=${x => set({ day: Number(x) })} />`}</div><//>`;
}
export function Schedule() {
  const [form, setForm] = useState(null), [starting, setStarting] = useState(null), order = { late: 0, today: 1, upcoming: 2, done: 3 };
  const list = store.data.plans.map(p => ({ p, s: planStatus(p, store.data.audits) })).sort((a, b) => order[a.s.state] - order[b.s.state] || a.s.due.localeCompare(b.s.due));
  const open = ({ p, s }) => s.audit ? go('audit-' + s.audit.id) : s.draft ? go('run-' + s.draft.id) : setStarting(p);
  return html`<div class="in page"><${Head} title="Schedule"><button class="btn primary" disabled=${!store.data.locations.length} onClick=${() => setForm({})}><${Icon} n="plus" />Plan a visit</button><//>
    ${list.length ? html`<ul class="rows">${list.map(x => { const { p, s } = x; return html`<li key=${p.id} class="with"><button onClick=${() => open(x)}><span><b>${nameOf('locations', p.locationId, 'Deleted location')}</b><small>${nameOf('templates', p.templateId, 'Deleted checklist')}, ${nameOf('people', p.personId, 'nobody yet')}</small></span><time>${often(p)}</time>${s.state === 'done' ? html`<${Status} tone="good" icon="check">Done ${day(s.audit.doneAt)}<//>` : html`<${Status} tone=${s.state === 'late' ? 'bad' : s.state === 'today' ? 'wait' : 'quiet'} icon=${s.state === 'late' ? 'alert' : 'clock'}>${s.draft ? 'In progress' : dueText(s.due)}<//>`}</button><button class="iconbtn" aria-label="Edit visit" title="Edit" onClick=${() => setForm(p)}><${Icon} n="edit" /></button><button class="iconbtn" aria-label="Delete visit" title="Delete" onClick=${() => removeWithUndo('plans', p, 'Visit')}><${Icon} n="trash" /></button></li>`; })}</ul>`
      : html`<${Empty} icon="calendar" title="No planned visits"><p>Pick a location, a checklist and how often. It shows up on the overview when it is due.</p><//>`}
    ${form && html`<${PlanForm} plan=${form.id ? form : null} onClose=${() => setForm(null)} />`}${starting && html`<${StartAudit} plan=${starting} onClose=${() => setStarting(null)} />`}</div>`;
}
