import { render } from '../vendor/preact-htm.js';
import { html, useState, useEffect, Icon, Toast, Select, options, memo, me, ROLES } from './ui.js';
import { store, start, useStore } from './store.js';
import { hasSample, removeSample } from './setup.js';
import { Overview } from './overview.js';
import { Audits, RunAudit, Report } from './audits.js';
import { Tasks, Task } from './tasks.js';
import { Checklists, Checklist } from './checklists.js';
import { Locations, Location, People, Schedule } from './places.js';
import { isOverdue, isOpen } from './logic.js';

const NAV = [['overview', 'Overview', 'home'], ['audits', 'Audits', 'audit'], ['tasks', 'Tasks', 'task'], ['repairs', 'Repairs', 'repair'], ['schedule', 'Schedule', 'calendar'], ['checklists', 'Checklists', 'list'], ['locations', 'Locations', 'place'], ['people', 'People', 'people']];
const PAGES = { overview: Overview, audits: Audits, checklists: Checklists, locations: Locations, people: People, schedule: Schedule, run: RunAudit, audit: Report, task: Task, checklist: Checklist, location: Location };
const PARENT = { run: 'audits', audit: 'audits', task: 'tasks', checklist: 'checklists', location: 'locations' };
const read = () => { const [page, id] = location.hash.slice(1).split('-'); return PAGES[page] || page === 'tasks' || page === 'repairs' ? { page, id } : { page: 'overview' }; };

function More({ onClose }) {
  const [sure, setSure] = useState(false);
  return html`<div class="more"><nav>${NAV.slice(4).map(([p, t, i]) => html`<a href=${'#' + p} onClick=${onClose}><${Icon} n=${i} />${t}</a>`)}</nav><${Who} id="who-m" />
    ${hasSample() && html`<${Sample} />`}</div>`;
}
const Who = ({ id }) => { const [, tick] = useState(0); return store.data.people.length > 0 && html`<div class="who"><${Select} id=${id} label="You are" value=${me()?.id} options=${options('people')} onChange=${v => { memo.set('me', v); tick(n => n + 1); dispatchEvent(new Event('hashchange')); }} /></div>`; };
function Sample() {
  const [step, setStep] = useState(0);
  return html`<div class="sample"><small>Sample data is loaded. It is made up.</small><button class="link" disabled=${step === 2} onClick=${async () => { if (!step) return setStep(1); setStep(2); await removeSample(); setStep(0); location.hash = 'overview'; }}>${['Remove sample data', 'Tap again to remove it', 'Removing…'][step]}</button></div>`;
}

function App() {
  useStore();
  const [route, setRoute] = useState(read), [more, setMore] = useState(false);
  useEffect(() => { let was = location.hash; const f = () => { setRoute(read()); setMore(false); if (location.hash !== was) { was = location.hash; scrollTo(0, 0); } }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  if (store.mode === 'loading' || store.mode === 'broken') return html`<p class="boot">${store.mode === 'broken' ? store.error : store.slow ? 'Still trying to reach your saved data. Check your connection.' : 'Opening Moonreport…'}</p>`;

  if (store.busy) return html`<div class="boot" role="status"><p>${store.busy}</p>${store.part != null && html`<progress max="1" value=${store.part}></progress>`}${store.error && html`<p class="problem">${store.error}</p>`}</div>`;

  const { page, id } = route, Page = PAGES[page], task = page === 'task' && store.data.tasks.find(t => t.id === id);
  const on = task?.kind === 'repair' ? 'repairs' : PARENT[page] || page, late = kind => store.data.tasks.filter(t => t.kind === kind && isOverdue(t)).length;
  const link = ([p, t, i]) => { const n = p === 'tasks' ? late('task') : p === 'repairs' ? late('repair') : 0; return html`<a href=${'#' + p} aria-current=${on === p ? 'page' : undefined}><${Icon} n=${i} /><span>${t}</span>${n > 0 && html`<i aria-label=${n + ' late'}>${n}</i>`}</a>`; };
  return html`<aside class="rail"><a class="logo" href="#overview">Moonreport</a><nav aria-label="Main">${NAV.map(link)}</nav><${Who} id="who-r" />${hasSample() && html`<${Sample} />`}</aside>
    <main><div class=${window.claude?.use ? 'topbar' : 'topbar bare'}><a class="logo" href="#overview">Moonreport</a><span class="saving" role="status">${store.saving ? 'Saving…' : ''}</span><claude-people></claude-people><claude-comment></claude-comment><claude-share></claude-share></div>
      ${store.error && html`<p class="problem bar" role="alert">${store.error}</p>`}
      ${store.mode === 'local' && html`<p class="notice bar">Saved in this browser only. Other people and devices won’t see it.</p>`}
      ${store.mode === 'memory' && html`<p class="notice bar">This browser is blocking storage, so nothing here will be kept after you close it.</p>`}
      ${page === 'tasks' || page === 'repairs' ? html`<${Tasks} key=${page} kind=${page === 'tasks' ? 'task' : 'repair'} />` : html`<${Page} key=${page + (id || '')} id=${id} />`}</main>
    <nav class="tabs" aria-label="Main">${NAV.slice(0, 4).map(link)}<button aria-expanded=${more} class=${NAV.slice(4).some(([p]) => p === on) ? 'on' : ''} onClick=${() => setMore(!more)}><${Icon} n="more" /><span>More</span></button></nav>
    ${more && html`<div class="scrim" onClick=${() => setMore(false)}></div><${More} onClose=${() => setMore(false)} />`}<${Toast} />`;
}

const root = document.getElementById('app');
root.textContent = '';
render(html`<${App} />`, root);
start();
