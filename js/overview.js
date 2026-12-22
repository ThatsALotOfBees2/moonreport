import { html, useState, Head, Tag, ScoreLine, Icon, Seg, Select, Status, Empty, options, day, dueText, plural, memo, me } from './ui.js';
import { store, nameOf } from './store.js';
import { overview, planStatus, PASS_MARK } from './logic.js';
import { StartAudit } from './audits.js';
import { addSample, addStarters } from './setup.js';

function Welcome() {
  return html`<section class="welcome"><div class="in">
    <h1>Walk the store. Fix what fails.</h1>
    <p>Fill in a checklist on your phone, get a score, and every failed check becomes a task with someone’s name on it.</p>
    <div class="shelf" aria-hidden="true">${[[94, 'Front door'], [71, 'Shop floor'], [88, 'Back room']].map(([s, n]) => html`<${Tag} score=${s} name=${n} low=${s < 80} />`)}</div>
    <div class="row"><button class="btn butter" disabled=${store.readOnly} onClick=${addSample}>Try it with a sample chain</button>
    <button class="btn onfield" disabled=${store.readOnly} onClick=${() => { addStarters(); location.hash = 'locations'; }}>Set up my own locations</button></div>
    <small>The sample chain is made up. You can remove it with one button later.</small></div></section>`;
}

const Delta = ({ now, before, unit = '' }) => now == null || before == null ? null
  : html`<small>${now === before ? 'Same as' : `${now > before ? 'Up' : 'Down'} ${Math.abs(now - before)}${unit} on`} the period before</small>`;

export function Overview() {
  const [days, setDays] = useState(Number(memo.get('days')) || 30), [at, setAt] = useState(memo.get('at')), [starting, setStarting] = useState(null);
  const d = store.data;
  if (!d.locations.length) return html`<${Welcome} />`;
  const where = d.locations.some(l => l.id === at) ? at : '';
  const o = overview(d, { days, locationId: where });
  const below = o.places.filter(p => p.score != null && p.score < PASS_MARK), scored = o.places.filter(p => p.score != null);
  const title = !scored.length ? 'No audits in this period yet' : where ? `${nameOf('locations', where)} is averaging ${o.score}%`
    : below.length ? `${below.length === 1 ? below[0].name + ' is' : below.length + ' locations are'} below the ${PASS_MARK}% pass mark` : `Every audited location is at ${PASS_MARK}% or better`;
  const due = d.plans.filter(p => !where || p.locationId === where).map(p => ({ p, s: planStatus(p, d.audits) })).filter(x => x.s.state === 'today' || x.s.state === 'late').sort((a, b) => a.s.due.localeCompare(b.s.due));
  const late = [...o.overdue].sort((a, b) => a.due.localeCompare(b.due));

  return html`
  <section class="field-band"><div class="in">
    <${Head} title=${title}>
      <${Select} id="ov-place" label="Location" hint=${false} value=${where} none="All locations" options=${options('locations')} onChange=${v => { setAt(v); memo.set('at', v); }} />
      <${Seg} label="Period" value=${days} options=${[[30, '30 days'], [90, '90 days']]} onChange=${v => { setDays(v); memo.set('days', v); }} />
    <//>
    <div class="shelf">${o.places.map(p => html`<${Tag} key=${p.id} score=${p.score} name=${p.name} low=${p.score != null && p.score < PASS_MARK} href=${'#location-' + p.id} sub=${p.overdue ? plural(p.overdue, 'late task') : p.count ? plural(p.count, 'audit') : 'Not audited'} />`)}</div>
  </div></section>

  <div class="in page">
    <dl class="figures">
      <div><dt>Average score</dt><dd>${o.score == null ? '–' : o.score + '%'}</dd><${Delta} now=${o.score} before=${o.prevScore} unit=" points" /></div>
      <div><dt>Audits done</dt><dd>${o.audits}</dd><${Delta} now=${o.audits} before=${o.prevAudits} /></div>
      <div><dt>Open tasks and repairs</dt><dd>${o.open}</dd><small>${late.length ? html`<${Status} tone="bad" icon="alert">${late.length} late<//>` : 'None late'}</small></div>
      <div><dt>Closed on time</dt><dd>${o.onTime == null ? '–' : o.onTime + '%'}</dd><small>${plural(o.closed, 'closed', 'closed')} in this period</small></div>
    </dl>

    <div class="cols">
      <section><h2>Average score by week</h2><${ScoreLine} points=${o.weeks} mark=${PASS_MARK} caption="Average audit score by week" />
        <details><summary>Show as a table</summary><table><thead><tr><th>Week of</th><th class="n">Score</th><th class="n">Audits</th></tr></thead><tbody>${o.weeks.map(w => html`<tr><td>${day(w.start)}</td><td class="n">${w.score == null ? '–' : w.score + '%'}</td><td class="n">${w.count}</td></tr>`)}</tbody></table></details></section>
      <section><h2>Checks that fail most</h2>${o.topFails.length ? html`<ol class="bars">${o.topFails.map(x => html`<li><span>${x.text}</span><div title=${`${plural(x.count, 'failure')} in ${plural(x.places, 'location')}`}><i style=${`width:${x.count / o.topFails[0].count * 82}%`}></i><b>${x.count}</b></div></li>`)}</ol>` : html`<p class="quiet">Nothing failed in this period.</p>`}</section>
    </div>

    <div class="cols">
      <section><h2>Visits to do</h2>${due.length ? html`<ul class="rows">${due.map(({ p, s }) => html`<li key=${p.id}><button onClick=${() => s.draft ? location.hash = 'run-' + s.draft.id : setStarting(p)}><span><b>${nameOf('locations', p.locationId, 'Deleted location')}</b><small>${nameOf('templates', p.templateId, 'Deleted checklist')}, ${nameOf('people', p.personId)}</small></span><${Status} tone=${s.state === 'late' ? 'bad' : 'wait'} icon=${s.state === 'late' ? 'alert' : 'clock'}>${s.draft ? 'Carry on' : dueText(s.due)}<//></button></li>`)}</ul>` : html`<p class="quiet">Nothing due today. <a href="#schedule">See the schedule</a></p>`}</section>
      <section><h2>Late tasks and repairs</h2>${late.length ? html`<ul class="rows">${late.slice(0, 6).map(t => html`<li key=${t.id}><a href=${'#task-' + t.id}><span><b>${t.title}</b><small>${nameOf('locations', t.locationId, 'Deleted location')}, ${t.vendor || nameOf('people', t.personId)}</small></span><${Status} tone="bad" icon="alert">${dueText(t.due)}<//></a></li>`)}</ul>${late.length > 6 && html`<p><a href="#tasks">See all ${late.length}</a></p>`}` : html`<p class="quiet">Nothing is late.</p>`}</section>
    </div>
  </div>
  ${starting && html`<${StartAudit} plan=${starting} onClose=${() => setStarting(null)} />`}`;
}
