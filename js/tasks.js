import { html, useState, Head, Icon, Seg, Select, Status, Dialog, Empty, Photos, Text, Tick, useDraft, options, day, clock, longDay, dueText, plural, me, go, toast, removeWithUndo } from './ui.js';
import { store, find, put, nameOf, saveFile, canSave } from './store.js';
import { uid, dayKey, addDays, isOverdue, isOpen, csv } from './logic.js';
import { STATES, TaskState, Gone } from './audits.js';

const CATEGORIES = ['Equipment', 'Building', 'Lighting', 'Plumbing', 'IT and tills', 'Safety', 'Other'].map(x => [x, x]);
const PRIORITY = [['high', 'High'], ['normal', 'Normal'], ['low', 'Low']];
const words = { task: ['task', 'Tasks', 'New task', 'What needs doing?'], repair: ['repair', 'Repairs', 'Report a repair', 'What is broken?'] };

export function TaskForm({ kind, task, locationId = '', onClose }) {
  const [v, set, clear] = useDraft(task ? task.id : 'new-' + kind, task || { kind, title: '', detail: '', locationId, personId: '', vendor: '', category: 'Equipment', priority: 'normal', due: dayKey(addDays(Date.now(), 3)), needPhoto: kind === 'task' && store.photos, photos: [] });
  const close = () => { clear(); onClose(); };
  const save = () => {
    if (!v.title.trim()) return kind === 'repair' ? 'Say what is broken.' : 'Give the task a name.';
    if (!v.locationId) return 'Choose a location.';
    const now = Date.now(), who = me()?.id || '';
    if (task) { const live = find('tasks', task.id) || task; put('tasks', { ...live, title: v.title.trim(), detail: v.detail, locationId: v.locationId, personId: v.personId, vendor: v.vendor, category: v.category, priority: v.priority, due: v.due, needPhoto: v.needPhoto, photos: v.photos, log: [...live.log, { at: now, personId: who, text: 'Edited' }] }); toast('Saved'); }
    else { const t = put('tasks', { ...v, title: v.title.trim(), id: uid(), status: 'open', proof: [], createdAt: now, log: [{ at: now, personId: who, text: kind === 'repair' ? 'Reported' : 'Created' }] }); toast(kind === 'repair' ? 'Repair reported' : 'Task created'); go('task-' + t.id); }
    close();
  };
  return html`<${Dialog} title=${task ? `Edit ${words[kind][0]}` : words[kind][2]} submit=${task ? 'Save' : kind === 'repair' ? 'Report' : 'Create task'} onClose=${close} onSubmit=${save}>
    <${Text} id="tf-title" label=${words[kind][3]} value=${v.title} onInput=${x => set({ title: x })} maxlength="140" />
    <${Text} id="tf-detail" label="Details" area value=${v.detail} onInput=${x => set({ detail: x })} />
    <${Photos} id="tf-photos" value=${v.photos} onChange=${x => set({ photos: x })} />
    <div class="two"><${Select} id="tf-place" label="Location" none="Choose a location" value=${v.locationId} options=${options('locations')} onChange=${x => set({ locationId: x, personId: v.personId || find('locations', x)?.managerId || '' })} />
      <${Select} id="tf-who" label="Who" none="Nobody yet" value=${v.personId} options=${options('people')} onChange=${x => set({ personId: x })} />
      ${kind === 'repair' && html`<${Select} id="tf-cat" label="Type" value=${v.category} options=${CATEGORIES} onChange=${x => set({ category: x })} /><${Text} id="tf-vendor" label="Outside company" value=${v.vendor || ''} onInput=${x => set({ vendor: x })} />`}
      <${Select} id="tf-pri" label="Priority" value=${v.priority} options=${PRIORITY} onChange=${x => set({ priority: x })} />
      <${Text} id="tf-due" label="Due" type="date" value=${v.due} onInput=${x => set({ due: x })} /></div>
    ${store.photos && html`<${Tick} id="tf-proof" label="Needs a photo to prove it is done" checked=${v.needPhoto} onChange=${x => set({ needPhoto: x })} />`}<//>`;
}

export function Tasks({ kind }) {
  const [show, setShow] = useState('active'), [place, setPlace] = useState(''), [who, setWho] = useState(''), [find_, setFind] = useState(''), [n, setN] = useState(40), [adding, setAdding] = useState(false);
  const text = find_.trim().toLowerCase();
  const all = store.data.tasks.filter(t => t.kind === kind && (!place || t.locationId === place) && (!who || t.personId === who) && (!text || (t.title + ' ' + t.detail).toLowerCase().includes(text)));
  const of = { active: all.filter(isOpen), late: all.filter(t => isOverdue(t)), review: all.filter(t => t.status === 'review'), done: all.filter(t => !isOpen(t)) };
  const rows = [...of[show]].sort((a, b) => show === 'done' ? b.doneAt - a.doneAt : (a.due || '9') < (b.due || '9') ? -1 : (a.due || '9') > (b.due || '9') ? 1 : 0);
  const save = async () => {
    const out = [['Title', 'Details', 'Location', 'Who', 'Outside company', 'Priority', 'Status', 'Due', 'Created', 'Done'], ...rows.map(t => [t.title, t.detail, nameOf('locations', t.locationId, ''), nameOf('people', t.personId, ''), t.vendor, t.priority, STATES[t.status], t.due, dayKey(t.createdAt), t.doneAt ? dayKey(t.doneAt) : ''])];
    try { await saveFile(kind + 's.csv', csv(out)); } catch (e) { toast(e.message); }
  };
  return html`<div class="in page"><${Head} title=${words[kind][1]}>${canSave() && rows.length > 0 && html`<button class="btn" onClick=${save}><${Icon} n="save" />Spreadsheet</button>`}
      <button class="btn primary" disabled=${!store.data.locations.length} onClick=${() => setAdding(true)}><${Icon} n="plus" />${words[kind][2]}</button><//>
    <div class="filters"><${Seg} label="Show" value=${show} onChange=${setShow} options=${[['active', 'Open', of.active.length], ['late', 'Late', of.late.length], ['review', 'To approve', of.review.length], ['done', 'Done', of.done.length]]} />
      <${Select} id="tk-place" label="Location" hint=${false} none="All locations" value=${place} options=${options('locations')} onChange=${setPlace} />
      <${Select} id="tk-who" label="Who" hint=${false} none="Everyone" value=${who} options=${options('people')} onChange=${setWho} />
      <input id="tk-find" type="search" aria-label="Search" placeholder="Search" value=${find_} onInput=${e => setFind(e.target.value)} /></div>
    ${rows.length ? html`<ul class="rows">${rows.slice(0, n).map(t => html`<li key=${t.id}><a href=${'#task-' + t.id}><span><b>${t.title}</b><small>${nameOf('locations', t.locationId, 'Deleted location')}, ${t.vendor || nameOf('people', t.personId, 'nobody yet')}</small></span>${isOpen(t) && t.priority === 'high' && html`<${Status} tone="bad">High<//>`}${isOpen(t) && t.repeat > 0 && html`<${Status} tone="wait" icon="repeat">Repeat<//>`}<${TaskState} t=${t} /></a></li>`)}</ul>${rows.length > n && html`<button class="btn" onClick=${() => setN(n + 40)}>Show more</button>`}`
      : html`<${Empty} icon=${kind} title=${show === 'late' ? 'Nothing is late' : show === 'review' ? 'Nothing to approve' : `No ${kind}s here`}><p>${kind === 'task' ? 'Failed checks in an audit land here by themselves.' : 'Broken oven, dead light, leaking tap: report it here with a photo.'}</p><//>`}
    ${adding && html`<${TaskForm} kind=${kind} locationId=${place} onClose=${() => setAdding(false)} />`}</div>`;
}

const STEPS = ['open', 'doing', 'review', 'done'];
export function Task({ id }) {
  const t = find('tasks', id), [editing, setEditing] = useState(false), [back, setBack] = useState(false), [why, setWhy] = useState(''), [note, setNote] = useState('');
  if (!t) return html`<${Gone} what="task" back="#tasks" />`;
  const who = me(), boss = who?.role !== 'store', from = t.auditId && find('audits', t.auditId);
  const log = (text, o = {}) => put('tasks', { ...find('tasks', id), ...o, log: [...find('tasks', id).log, { at: Date.now(), personId: who?.id || '', text }] });
  const lacks = t.needPhoto && store.photos && !t.proof.length;
  return html`<div class="in page narrow"><${Head} back=${'#' + t.kind + 's'} title=${t.title} sub=${`${nameOf('locations', t.locationId, 'Deleted location')}, ${t.vendor ? t.vendor + ', ' : ''}${nameOf('people', t.personId, 'nobody yet')}`}>
      <button class="btn" onClick=${() => setEditing(true)}><${Icon} n="edit" />Edit</button><button class="iconbtn" aria-label="Delete" title="Delete" onClick=${() => { removeWithUndo('tasks', t, t.kind === 'repair' ? 'Repair' : 'Task'); go(t.kind + 's'); }}><${Icon} n="trash" /></button><//>
    <ol class="steps">${STEPS.map((s, i) => html`<li class=${i < STEPS.indexOf(t.status) || t.status === 'done' ? 'past' : i === STEPS.indexOf(t.status) ? 'now' : ''} aria-current=${s === t.status ? 'step' : undefined}>${STATES[s]}</li>`)}</ol>
    <p class="chips"><${TaskState} t=${t} />${t.due && t.status !== 'open' && html`<${Status} tone="quiet">${t.status === 'done' ? 'Was due ' + day(t.due) : dueText(t.due)}<//>`}${t.priority !== 'normal' && html`<${Status} tone=${t.priority === 'high' ? 'bad' : 'quiet'}>${t.priority === 'high' ? 'High' : 'Low'} priority<//>`}${t.category && t.kind === 'repair' && html`<${Status} tone="quiet">${t.category}<//>`}${t.repeat > 0 && html`<${Status} tone="wait" icon="repeat">Failed ${t.repeat + 1} audits in a row<//>`}</p>
    ${t.detail && html`<p class="detail">${t.detail}</p>`}${t.photos?.length > 0 && html`<${Photos} value=${t.photos} />`}
    ${from && html`<p><a href=${'#audit-' + from.id}>From ${from.templateName}, ${longDay(from.doneAt)}</a></p>`}
    <section class="do">
      ${t.status === 'open' && html`<h2>Next: get it fixed</h2><button class="btn primary" onClick=${() => log('Started', { status: 'doing' })}>Start on it</button>`}
      ${t.status === 'doing' && html`<h2>${t.needPhoto && store.photos ? 'Show that it is fixed' : 'Fixed?'}</h2><${Photos} id="tk-proof" need=${lacks} label=${lacks ? 'Photo of the fix' : 'Add photo'} value=${t.proof} onChange=${p => put('tasks', { ...find('tasks', id), proof: p })} /><button class="btn primary" disabled=${lacks} onClick=${() => log('Sent for approval', { status: 'review' })}>Send for approval</button>${lacks && html`<small>Add a photo first.</small>`}`}
      ${t.status === 'review' && html`<h2>${boss ? 'Is it really fixed?' : 'Waiting for a manager to approve it'}</h2><${Photos} value=${t.proof} />${boss && html`<div class="row"><button class="btn primary" onClick=${() => { log('Approved', { status: 'done', doneAt: Date.now() }); toast('Approved and closed'); }}><${Icon} n="check" />Approve</button><button class="btn" onClick=${() => setBack(true)}>Send back</button></div>`}`}
      ${t.status === 'done' && html`<h2>Done ${t.doneAt ? 'on ' + longDay(t.doneAt) : ''}</h2>${t.proof?.length > 0 && html`<${Photos} value=${t.proof} />`}<button class="btn" onClick=${() => log('Opened again', { status: 'open', doneAt: null })}>Open it again</button>`}
    </section>
    <section><h2>History</h2><ul class="log">${[...t.log].reverse().map(l => html`<li><time>${day(l.at)}, ${clock(l.at)}</time><span><b>${nameOf('people', l.personId, 'Someone')}</b> ${l.text}</span></li>`)}</ul>
      <form class="say" onSubmit=${e => { e.preventDefault(); if (note.trim()) { log('wrote: ' + note.trim()); setNote(''); } }}><input id="tk-note" aria-label="Add a comment" placeholder="Add a comment" value=${note} onInput=${e => setNote(e.target.value)} /><button class="btn">Add</button></form></section>
    ${editing && html`<${TaskForm} kind=${t.kind} task=${t} onClose=${() => setEditing(false)} />`}
    ${back && html`<${Dialog} title="Send it back" submit="Send back" onClose=${() => setBack(false)} onSubmit=${() => { if (!why.trim()) return 'Say what is still wrong.'; log('Sent back: ' + why.trim(), { status: 'doing', proof: [] }); setWhy(''); setBack(false); }}><${Text} id="tk-why" label="What is still wrong?" area value=${why} onInput=${setWhy} /><//>`}</div>`;
}
