import { html, useState, useEffect, useRef, Head, Icon, Seg, Select, Status, Result, Dialog, Empty, Photos, Tag, Text, Field, useDraft, options, day, longDay, clock, dueText, plural, me, go, toast, removeWithUndo } from './ui.js';
import { store, find, put, nameOf, saveFile, canSave } from './store.js';
import { uid, scoreAudit, draftTasks, verdict, needsPhoto, earned, planStatus, csv, dayKey, repeatCount, PASS_MARK } from './logic.js';

/* ---------- start ---------- */
export function StartAudit({ plan, locationId = '', onClose }) {
  const [v, set] = useState({ locationId: plan?.locationId || locationId, templateId: plan?.templateId || '', personId: me()?.id || '' });
  const start = () => {
    const t = find('templates', v.templateId);
    if (!v.locationId || !t) return 'Choose a location and a checklist.';
    // The checklist is copied in, so editing it later never changes old reports.
    const a = put('audits', { id: uid(), templateId: t.id, templateName: t.name, passMark: t.passMark, sections: t.sections, locationId: v.locationId, personId: v.personId, status: 'draft', startedAt: Date.now(), answers: {} });
    onClose(); go('run-' + a.id);
  };
  if (!store.data.templates.length) return html`<${Dialog} title="Start an audit" submit="Go to checklists" onClose=${onClose} onSubmit=${() => { onClose(); go('checklists'); }}><p>You need a checklist first.</p><//>`;
  return html`<${Dialog} title="Start an audit" submit="Start" onClose=${onClose} onSubmit=${start}>
    <${Select} id="st-place" label="Location" none="Choose a location" value=${v.locationId} options=${options('locations')} onChange=${x => set({ ...v, locationId: x })} />
    <${Select} id="st-list" label="Checklist" none="Choose a checklist" value=${v.templateId} options=${options('templates')} onChange=${x => set({ ...v, templateId: x })} />
    <${Select} id="st-who" label="Done by" none="Nobody" value=${v.personId} options=${options('people')} onChange=${x => set({ ...v, personId: x })} /><//>`;
}

/* ---------- list ---------- */
export function Audits() {
  const [show, setShow] = useState('all'), [place, setPlace] = useState(''), [list, setList] = useState(''), [n, setN] = useState(30), [starting, setStarting] = useState(false);
  const all = store.data.audits.filter(a => (!place || a.locationId === place) && (!list || a.templateId === list));
  const of = { all, draft: all.filter(a => a.status === 'draft'), failed: all.filter(a => a.status === 'done' && !a.passed) };
  const rows = [...of[show]].sort((a, b) => (b.doneAt || b.startedAt) - (a.doneAt || a.startedAt));
  const save = async () => {
    const out = [['Date', 'Location', 'Checklist', 'Done by', 'Score %', 'Result', 'Failed checks'], ...rows.filter(a => a.status === 'done').map(a => [dayKey(a.doneAt), nameOf('locations', a.locationId, ''), a.templateName, nameOf('people', a.personId, ''), a.score, a.passed ? 'Passed' : 'Failed', a.failed])];
    try { await saveFile('audits.csv', csv(out)); } catch (e) { toast(e.message); }
  };
  return html`<div class="in page"><${Head} title="Audits">
      ${canSave() && rows.length > 0 && html`<button class="btn" onClick=${save}><${Icon} n="save" />Spreadsheet</button>`}
      <button class="btn primary" disabled=${!store.data.locations.length} onClick=${() => setStarting(true)}><${Icon} n="plus" />Start an audit</button><//>
    <div class="filters"><${Seg} label="Show" value=${show} onChange=${setShow} options=${[['all', 'All', all.length], ['draft', 'In progress', of.draft.length], ['failed', 'Failed', of.failed.length]]} />
      <${Select} id="au-place" label="Location" hint=${false} none="All locations" value=${place} options=${options('locations')} onChange=${setPlace} />
      <${Select} id="au-list" label="Checklist" hint=${false} none="All checklists" value=${list} options=${options('templates')} onChange=${setList} /></div>
    ${rows.length ? html`<ul class="rows">${rows.slice(0, n).map(a => html`<li key=${a.id}><a href=${(a.status === 'draft' ? '#run-' : '#audit-') + a.id}><strong class="pct">${a.status === 'done' && a.score != null ? a.score + '%' : '–'}</strong><span><b>${nameOf('locations', a.locationId, 'Deleted location')}</b><small>${a.templateName}, ${nameOf('people', a.personId)}</small></span><time>${day(a.doneAt || a.startedAt)}</time><${Result} audit=${a} /></a></li>`)}</ul>${rows.length > n && html`<button class="btn" onClick=${() => setN(n + 30)}>Show more</button>`}`
      : html`<${Empty} icon="audit" title="No audits here"><p>${store.data.locations.length ? 'Start one, or change the filters above.' : html`<a href="#locations">Add a location</a> first, then audit it.`}</p><//>`}
    ${starting && html`<${StartAudit} locationId=${place} onClose=${() => setStarting(false)} />`}</div>`;
}

/* ---------- fill in ---------- */
function Answer({ q, a = {}, onChange, flag, repeat }) {
  const v = verdict(q, a), set = o => onChange({ ...a, na: false, ...o }), [open, setOpen] = useState(false), id = 'q-' + q.id;
  const showNote = open || v === 'fail' || !!a.note, wantsPhoto = needsPhoto(q, a);
  const range = [q.min !== '' && q.min != null && `from ${q.min}`, q.max !== '' && q.max != null && `up to ${q.max}`].filter(Boolean).join(' ');
  return html`<li class=${'q' + (v ? ' ' + v : '') + (flag ? ' flag' : '')} id=${id}>
    <p id=${id + '-t'}>${q.text}${q.critical && html` <${Status} tone="bad">Critical<//>`}${repeat > 0 && html` <${Status} tone="wait" icon="repeat">Failed last ${repeat === 1 ? 'time' : repeat + ' times'}<//>`}</p>
    <div class="ans" role="group" aria-labelledby=${id + '-t'}>
      ${q.type === 'check' && [['pass', 'Pass', 'check'], ['fail', 'Fail', 'cross']].map(([k, t, i]) => html`<button type="button" class=${k} aria-pressed=${!a.na && a.v === k} onClick=${() => set({ v: k })}><${Icon} n=${i} />${t}</button>`)}
      ${q.type === 'rating' && [1, 2, 3, 4, 5].map(k => html`<button type="button" class=${'star ' + (k <= 2 ? 'fail' : 'pass')} aria-pressed=${!a.na && a.v === k} aria-label=${k + ' out of 5'} onClick=${() => set({ v: k })}>${k}</button>`)}
      ${q.type === 'number' && html`<span class="num"><input id=${id + '-n'} type="text" inputmode="decimal" aria-labelledby=${id + '-t'} value=${a.v ?? ''} onInput=${e => set({ v: e.target.value.replace(',', '.').replace('−', '-') })} /><span>${q.unit}</span></span>${range && html`<small>Should be ${range}${q.unit}</small>`}${!a.na && String(a.v ?? '').trim() !== '' && !Number.isFinite(Number(a.v)) && html`<small class="problem">Type a number</small>`}`}
      ${q.type === 'text' && html`<textarea id=${id + '-x'} rows="2" aria-labelledby=${id + '-t'} value=${a.v ?? ''} onInput=${e => set({ v: e.target.value })}></textarea>`}
      <button type="button" class="na" aria-pressed=${!!a.na} title="Does not apply here" onClick=${() => onChange({ ...a, na: !a.na })}>N/A</button>
    </div>
    <div class="extra">${showNote ? html`<textarea id=${id + '-note'} rows="2" aria-label=${'Note for: ' + q.text} placeholder=${v === 'fail' ? 'What is wrong? This goes into the task.' : 'Note'} value=${a.note || ''} onInput=${e => onChange({ ...a, note: e.target.value })}></textarea>` : html`<button type="button" class="link" onClick=${() => setOpen(true)}><${Icon} n="note" s=${18} />Note</button>`}
      <${Photos} id=${id + '-p'} value=${a.photos} need=${wantsPhoto} label=${wantsPhoto ? 'Photo needed' : 'Photo'} onChange=${photos => onChange({ ...a, photos })} /></div></li>`;
}

export function RunAudit({ id }) {
  const audit = find('audits', id), [flag, setFlag] = useState(false), [review, setReview] = useState(null);
  const latest = useRef(audit); if (audit) latest.current = audit;
  if (!audit) return html`<${Gone} what="audit" back="#audits" />`;
  if (audit.status === 'done') { return html`<${Report} id=${id} />`; }
  const s = scoreAudit(audit, { photos: store.photos });
  const answer = (qid, a) => { latest.current = put('audits', { ...latest.current, answers: { ...latest.current.answers, [qid]: a } }, { delay: 500 }); };
  const finish = () => {
    if (s.missing.length) { setFlag(true); document.getElementById('q-' + s.missing[0])?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); return; }
    setReview(draftTasks(audit, { locations: store.data.locations, audits: store.data.audits }).map(t => ({ ...t, needPhoto: store.photos, keep: true, id: uid() })));
  };
  const submit = () => {
    const doneAt = Date.now(), who = me()?.id || '';
    review.filter(t => t.keep).forEach(({ keep, ...t }) => put('tasks', { ...t, createdAt: doneAt, log: [{ at: doneAt, personId: who, text: 'Created from the audit' }] }));
    put('audits', { ...latest.current, status: 'done', doneAt, score: s.score, passed: s.passed, failed: s.fails.length });
    go('audit-' + id); toast(review.some(t => t.keep) ? `Audit finished. ${plural(review.filter(t => t.keep).length, 'task')} created.` : 'Audit finished.');
  };
  const edit = (i, o) => setReview(review.map((t, j) => j === i ? { ...t, ...o } : t));
  return html`<div class="in page run"><${Head} back="#audits" title=${nameOf('locations', audit.locationId, 'Deleted location')} sub=${`${audit.templateName}, started ${longDay(audit.startedAt)} at ${clock(audit.startedAt)}`}>
      <button class="iconbtn" aria-label="Delete this audit" title="Delete this audit" onClick=${() => { removeWithUndo('audits', audit, 'Audit'); go('audits'); }}><${Icon} n="trash" /></button><//>
    ${!store.photos && html`<p class="notice">Photos can’t be added from this account, so checks that normally need one can be finished without it.</p>`}
    ${audit.sections.map(sec => html`<section key=${sec.id}><h2>${sec.title}</h2><ul class="qs">${sec.questions.map(q => html`<${Answer} key=${q.id} q=${q} a=${audit.answers[q.id]} flag=${flag && s.missing.includes(q.id)} repeat=${repeatCount(q.id, audit, store.data.audits)} onChange=${a => answer(q.id, a)} />`)}</ul></section>`)}
    <footer class="runbar"><div><progress max=${s.total} value=${s.done} aria-label="Answered"></progress><span>${s.done} of ${s.total} answered${flag && s.missing.length ? `, ${s.missing.length} left` : ''}</span></div><strong>${s.score == null ? '–' : s.score + '%'}</strong><button class="btn primary" onClick=${finish}>Finish</button></footer>
    ${review && html`<${Dialog} title=${review.length ? `${plural(review.length, 'failed check')}, ${s.score == null ? 'no score' : s.score + '%'}` : `All clear${s.score == null ? '' : ', ' + s.score + '%'}`} submit=${review.some(t => t.keep) ? `Finish and create ${plural(review.filter(t => t.keep).length, 'task')}` : 'Finish'} onClose=${() => setReview(null)} onSubmit=${submit}>
      ${review.length ? html`<p>Each one becomes a task. Change who gets it, or untick what is already fixed.</p><ul class="fixes">${review.map((t, i) => html`<li key=${t.id} class=${t.keep ? '' : 'off'}><label class="tick" for=${'fx-' + i}><input type="checkbox" id=${'fx-' + i} checked=${t.keep} onChange=${e => edit(i, { keep: e.target.checked })} /><span><b>${t.title}</b>${t.priority === 'high' && html` <${Status} tone="bad">High priority<//>`}</span></label>
        <div class="two"><${Select} id=${'fw-' + i} label="Who" none="Nobody yet" value=${t.personId} options=${options('people')} onChange=${v => edit(i, { personId: v })} /><${Text} id=${'fd-' + i} label="Due" type="date" value=${t.due} onInput=${v => edit(i, { due: v })} /></div></li>`)}</ul>` : html`<p>Nothing failed, so there are no tasks to hand out.</p>`}<//>`}</div>`;
}

export const Gone = ({ what, back }) => html`<div class="in page"><${Empty} icon="alert" title=${`This ${what} isn’t here`}><p>It may have been deleted. <a href=${back}>Go back</a></p><//></div>`;

/* ---------- report ---------- */
const shown = (q, a) => !a ? 'No answer' : a.na ? 'N/A' : q.type === 'check' ? (a.v === 'pass' ? 'Pass' : 'Fail') : q.type === 'rating' ? `${a.v} of 5` : q.type === 'number' ? `${a.v}${q.unit || ''}` : q.type === 'photo' ? 'Photo' : '';
export { shown };

export function Report({ id }) {
  const audit = find('audits', id), [busy, setBusy] = useState(false), [only, setOnly] = useState('all');
  if (!audit) return html`<${Gone} what="audit" back="#audits" />`;
  if (audit.status === 'draft') return html`<${RunAudit} id=${id} />`;
  const s = scoreAudit(audit), tasks = store.data.tasks.filter(t => t.auditId === id);
  const pdf = async () => { setBusy(true); try { const { auditPdf } = await import('./pdf.js'); await auditPdf(audit, tasks); } catch (e) { console.error(e); toast(e.message || 'The PDF could not be made.'); } setBusy(false); };
  return html`<section class="field-band slim"><div class="in"><${Head} back="#audits" title=${nameOf('locations', audit.locationId, 'Deleted location')} sub=${`${audit.templateName} by ${nameOf('people', audit.personId, 'someone')}, ${longDay(audit.doneAt)} at ${clock(audit.doneAt)}`}>
      ${canSave() && html`<button class="btn butter" disabled=${busy} onClick=${pdf}><${Icon} n="save" />${busy ? 'Making PDF…' : 'PDF report'}</button>`}
      <button class="iconbtn" aria-label="Delete this audit" title="Delete this audit" onClick=${() => { removeWithUndo('audits', audit, 'Audit'); go('audits'); }}><${Icon} n="trash" /></button><//>
    <div class="verdict"><${Tag} big score=${audit.score} low=${!audit.passed} name=${audit.passed ? 'Passed' : 'Failed'} sub=${s.critical ? plural(s.critical, 'critical failure') : `Pass mark ${audit.passMark}%`} />
      <ol class="secbars">${s.sections.map(x => html`<li><span>${x.title}</span><div><i style=${`width:${x.score ?? 0}%`}></i></div><b>${x.score == null ? '–' : x.score + '%'}</b></li>`)}</ol></div></div></section>
  <div class="in page">
    ${tasks.length > 0 && html`<section><h2>Tasks from this audit</h2><ul class="rows">${tasks.map(t => html`<li key=${t.id}><a href=${'#task-' + t.id}><span><b>${t.title}</b><small>${nameOf('people', t.personId, 'Nobody yet')}</small></span><${TaskState} t=${t} /></a></li>`)}</ul></section>`}
    <div class="filters"><${Seg} label="Show answers" value=${only} onChange=${setOnly} options=${[['all', 'All answers', s.total], ['fail', 'Failed only', s.fails.length]]} /></div>
    ${audit.sections.map(sec => { const qs = sec.questions.filter(q => only === 'all' || verdict(q, audit.answers[q.id]) === 'fail'); return qs.length > 0 && html`<section key=${sec.id}><h2>${sec.title}</h2><ul class="answers">${qs.map(q => { const a = audit.answers[q.id], v = verdict(q, a); return html`<li key=${q.id}><p>${q.text}${q.critical && html` <${Status} tone="quiet">Critical<//>`}</p>${q.type === 'text' && !a?.na ? html`<blockquote>${a?.v || 'No answer'}</blockquote>` : html`<${Status} tone=${{ pass: 'good', fail: 'bad' }[v] || 'quiet'} icon=${{ pass: 'check', fail: 'cross' }[v]}>${shown(q, a)}<//>`}${a?.note && html`<blockquote>${a.note}</blockquote>`}${a?.photos?.length > 0 && html`<${Photos} value=${a.photos} />`}</li>`; })}</ul></section>`; })}
    ${only === 'fail' && !s.fails.length && html`<p class="quiet">Nothing failed.</p>`}</div>`;
}

export const STATES = { open: 'To do', doing: 'Being fixed', review: 'To approve', done: 'Done' };
export const TaskState = ({ t }) => t.status === 'done' ? html`<${Status} tone="good" icon="check">Done<//>` : t.due && t.due < dayKey(Date.now()) ? html`<${Status} tone="bad" icon="alert">${dueText(t.due)}<//>` : html`<${Status} tone=${t.status === 'review' ? 'wait' : 'quiet'} icon=${t.status === 'review' ? 'clock' : undefined}>${t.status === 'open' ? dueText(t.due) : STATES[t.status]}<//>`;
