import { html, useState, Head, Icon, Select, Dialog, Empty, Text, Tick, Status, useDraft, plural, go, toast, removeWithUndo } from './ui.js';
import { store, find, put } from './store.js';
import { uid, TYPES, questionsOf, isScored } from './logic.js';
import { blankTemplate, blankSection, blankQuestion } from './templates.js';
import { addStarters } from './setup.js';
import { Gone } from './audits.js';

export function Checklists() {
  const list = [...store.data.templates].sort((a, b) => a.name.localeCompare(b.name));
  const copy = t => { const c = put('templates', { ...t, id: uid(), sample: undefined, name: t.name + ' copy', sections: t.sections.map(s => ({ ...s, id: uid(), questions: s.questions.map(q => ({ ...q, id: uid() })) })) }); go('checklist-' + c.id); };
  return html`<div class="in page"><${Head} title="Checklists"><button class="btn primary" onClick=${() => go('checklist-new')}><${Icon} n="plus" />New checklist</button><//>
    ${list.length ? html`<ul class="rows">${list.map(t => html`<li key=${t.id} class="with"><a href=${'#checklist-' + t.id}><span><b>${t.name}</b><small>${t.about || 'No description'}</small></span><span class="meta">${plural(questionsOf(t).length, 'check')}<br />Pass mark ${t.passMark}%</span></a><button class="iconbtn" aria-label=${'Copy ' + t.name} title="Make a copy" onClick=${() => copy(t)}><${Icon} n="copy" /></button><button class="iconbtn" aria-label=${'Delete ' + t.name} title="Delete" onClick=${() => removeWithUndo('templates', t, 'Checklist')}><${Icon} n="trash" /></button></li>`)}</ul>`
      : html`<${Empty} icon="list" title="No checklists yet"><p>Start with ready-made ones for store visits, food safety and opening, then change what you like.</p><button class="btn primary" onClick=${addStarters}>Add the ready-made ones</button><//>`}</div>`;
}

const move = (list, i, by) => { const x = [...list], [a] = x.splice(i, 1); x.splice(i + by, 0, a); return x; };

export function Checklist({ id }) {
  const saved = id === 'new' ? null : find('templates', id);
  if (id !== 'new' && !saved) return html`<${Gone} what="checklist" back="#checklists" />`;
  return html`<${Editor} key=${id} id=${id} saved=${saved} />`;
}

function Editor({ id, saved }) {
  const [t, set, clear] = useDraft('checklist-' + id, saved || blankTemplate()), [problem, setProblem] = useState(''), [open, setOpen] = useState('');
  const setS = (i, o) => set({ sections: t.sections.map((s, j) => j === i ? { ...s, ...o } : s) });
  const setQ = (i, k, o) => setS(i, { questions: t.sections[i].questions.map((q, j) => j === k ? { ...q, ...o } : q) });
  const save = () => {
    const sections = t.sections.map(s => ({ ...s, title: s.title.trim() || 'Checks', questions: s.questions.filter(q => q.text.trim()).map(q => ({ ...q, text: q.text.trim() })) })).filter(s => s.questions.length);
    if (!t.name.trim()) return setProblem('Give the checklist a name.');
    if (!sections.length) return setProblem('Add at least one check.');
    const wrong = questionsOf({ sections }).find(q => q.type === 'number' && ((q.min === '' && q.max === '') || [q.min, q.max].some(x => x !== '' && !Number.isFinite(Number(x))) || (q.min !== '' && q.max !== '' && Number(q.min) > Number(q.max))));
    if (wrong) return setProblem(`“${wrong.text}” needs a lowest or highest number that makes sense.`);
    const mark = Math.min(100, Math.max(0, Math.round(Number(t.passMark)) || 0));
    put('templates', { ...t, name: t.name.trim(), passMark: mark, sections, createdAt: t.createdAt || Date.now() }); clear(); toast('Checklist saved'); go('checklists');
  };
  return html`<div class="in page narrow"><${Head} back="#checklists" title=${saved ? saved.name : 'New checklist'}><button class="btn" onClick=${() => { clear(); go('checklists'); }}>Cancel</button><button class="btn primary" onClick=${save}>Save</button><//>
    ${problem && html`<p class="problem" role="alert">${problem}</p>`}
    <div class="two wide"><${Text} id="ck-name" label="Name" value=${t.name} onInput=${x => set({ name: x })} /><${Text} id="ck-mark" label="Pass mark, %" type="number" min="0" max="100" value=${t.passMark} onInput=${x => set({ passMark: x })} /></div>
    <${Text} id="ck-about" label="What is it for?" value=${t.about} onInput=${x => set({ about: x })} />
    ${t.sections.map((s, i) => html`<fieldset key=${s.id}><legend class="sr">Section ${i + 1}</legend><div class="sechead"><input id=${'cs-' + s.id} class="title" aria-label="Section name" placeholder="Section name, like Shop floor" value=${s.title} onInput=${e => setS(i, { title: e.target.value })} />
        <button type="button" class="iconbtn" aria-label="Move section up" disabled=${!i} onClick=${() => set({ sections: move(t.sections, i, -1) })}><${Icon} n="up" /></button><button type="button" class="iconbtn" aria-label="Move section down" disabled=${i === t.sections.length - 1} onClick=${() => set({ sections: move(t.sections, i, 1) })}><${Icon} n="down" /></button>
        <button type="button" class="iconbtn" aria-label="Delete section" onClick=${() => { const was = t.sections; set({ sections: was.filter((_, j) => j !== i) }); toast('Section deleted', () => set({ sections: was })); }}><${Icon} n="trash" /></button></div>
      <ul class="edit">${s.questions.map((q, k) => html`<li key=${q.id}><div class="line"><input id=${'cq-' + q.id} aria-label="Check" placeholder="What should they check?" value=${q.text} onInput=${e => setQ(i, k, { text: e.target.value })} /><button type="button" class="iconbtn" aria-expanded=${open === q.id} aria-label="Settings for this check" onClick=${() => setOpen(open === q.id ? '' : q.id)}><${Icon} n=${open === q.id ? 'up' : 'down'} /></button></div>
          ${open !== q.id ? html`<p class="chips"><${Status} tone="quiet">${TYPES[q.type]}<//>${q.critical && html`<${Status} tone="bad">Critical<//>`}${isScored(q) && Number(q.weight) !== 1 && html`<${Status} tone="quiet">Counts ×${q.weight}<//>`}${q.photo !== 'none' && q.type !== 'photo' && html`<${Status} tone="quiet" icon="camera">${q.photo === 'fail' ? 'Photo if it fails' : 'Always a photo'}<//>`}</p>`
          : html`<div class="two"><${Select} id=${'ct-' + q.id} label="Answer" value=${q.type} options=${Object.entries(TYPES)} onChange=${x => setQ(i, k, { type: x })} />
              ${isScored(q) && html`<${Select} id=${'cw-' + q.id} label="How much it counts" value=${String(q.weight)} options=${[['1', 'Normal'], ['2', 'Double'], ['3', 'Triple']]} onChange=${x => setQ(i, k, { weight: Number(x) })} />`}
              ${q.type === 'number' && html`<${Text} id=${'cl-' + q.id} label="Lowest allowed" inputmode="decimal" value=${q.min} onInput=${x => setQ(i, k, { min: x.replace(',', '.') })} /><${Text} id=${'ch-' + q.id} label="Highest allowed" inputmode="decimal" value=${q.max} onInput=${x => setQ(i, k, { max: x.replace(',', '.') })} /><${Text} id=${'cu-' + q.id} label="Unit" placeholder="°C" value=${q.unit} onInput=${x => setQ(i, k, { unit: x })} />`}
              ${q.type !== 'photo' && html`<${Select} id=${'cp-' + q.id} label="Photo" value=${q.photo} options=${[['none', 'Not needed'], ...(isScored(q) ? [['fail', 'Needed if it fails']] : []), ['always', 'Always needed']]} onChange=${x => setQ(i, k, { photo: x })} />`}</div>
            ${isScored(q) && html`<${Tick} id=${'cc-' + q.id} label="Critical: failing this fails the whole audit" checked=${q.critical} onChange=${x => setQ(i, k, { critical: x })} />`}
            <div class="row"><button type="button" class="btn small" disabled=${!k} onClick=${() => setS(i, { questions: move(s.questions, k, -1) })}><${Icon} n="up" s=${18} />Move up</button><button type="button" class="btn small" disabled=${k === s.questions.length - 1} onClick=${() => setS(i, { questions: move(s.questions, k, 1) })}><${Icon} n="down" s=${18} />Move down</button><button type="button" class="btn small" onClick=${() => setS(i, { questions: s.questions.filter((_, j) => j !== k) })}><${Icon} n="trash" s=${18} />Delete</button></div>`}</li>`)}</ul>
      <button type="button" class="btn small" onClick=${() => { const q = blankQuestion(); setS(i, { questions: [...s.questions, q] }); requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById('cq-' + q.id)?.focus())); }}><${Icon} n="plus" s=${18} />Add a check</button></fieldset>`)}
    <button type="button" class="btn" onClick=${() => set({ sections: [...t.sections, blankSection()] })}><${Icon} n="plus" />Add a section</button></div>`;
}
