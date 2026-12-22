// Audit report as an A4 PDF. The PDF library and fonts load only when someone asks for one.
import { nameOf, photoUrl, saveFile } from './store.js';
import { longDay, clock, day } from './ui.js';
import { scoreAudit, verdict, dayKey } from './logic.js';
import { shown, STATES } from './audits.js';

const at = p => new URL('../' + p, import.meta.url).href;
let ready;
const load = () => ready ||= (async () => {
  if (!window.jspdf) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = at('vendor/jspdf.umd.min.js'); s.onload = ok; s.onerror = () => no(new Error('The PDF tool did not load. Check your connection and try again.')); document.head.append(s); });
  // Own font, because the built-in PDF ones have no č, ć, đ, š or ž.
  return Promise.all(['fonts/Barlow_400Regular.ttf', 'fonts/Barlow_700Bold.ttf'].map(async f => {
    const r = await fetch(at(f)); if (!r.ok) throw new Error('The PDF fonts did not load. Try again.');
    const b = new Uint8Array(await r.arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s);
  }));
})().catch(e => { ready = null; throw e; });

async function picture(ref) {
  try {
    const img = new Image(); img.src = await photoUrl(ref); await img.decode();
    const k = Math.min(1, 700 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
    c.width = img.naturalWidth * k; c.height = img.naturalHeight * k; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return { data: c.toDataURL('image/jpeg', .8), w: c.width, h: c.height };
  } catch { return null; }
}

export async function auditPdf(audit, tasks) {
  const [regular, bold] = await load();
  const doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' }), M = 16, W = 210 - 2 * M;
  doc.addFileToVFS('r.ttf', regular); doc.addFont('r.ttf', 'Barlow', 'normal'); doc.addFileToVFS('b.ttf', bold); doc.addFont('b.ttf', 'Barlow', 'bold');
  let y = 0;
  const ink = (size, style = 'normal', c = [23, 24, 28]) => { doc.setFont('Barlow', style); doc.setFontSize(size); doc.setTextColor(...c); };
  const room = h => { if (y + h > 280) { doc.addPage(); y = 18; } };
  const para = (text, x, w, size, style, color) => { ink(size, style, color); const lh = size * .45; for (const l of doc.splitTextToSize(String(text), w)) { room(lh); ink(size, style, color); doc.text(l, x, y); y += lh; } };
  const s = scoreAudit(audit), place = nameOf('locations', audit.locationId, 'Deleted location'), RED = [179, 36, 27], GREEN = [11, 107, 43], SOFT = [92, 95, 105];

  doc.setFillColor(35, 64, 196); doc.rect(0, 0, 210, 50, 'F');
  ink(24, 'bold', [255, 255, 255]); doc.text(doc.splitTextToSize(place, 118)[0], M, 21);
  ink(12, 'normal', [213, 220, 255]); doc.text(audit.templateName, M, 30); doc.text(`${longDay(audit.doneAt)} at ${clock(audit.doneAt)}, ${nameOf('people', audit.personId, 'someone')}`, M, 37);
  doc.setFillColor(...(audit.passed ? [255, 223, 94] : [255, 255, 255])); doc.rect(150, 10, 44, 30, 'F');
  ink(38, 'bold', audit.passed ? [27, 26, 18] : RED); doc.text(audit.score == null ? '–' : audit.score + '%', 172, 26, { align: 'center' });
  ink(11, 'bold', audit.passed ? [27, 26, 18] : RED); doc.text(`${audit.passed ? 'Passed' : 'Failed'}, pass mark ${audit.passMark}%`, 172, 35, { align: 'center' });
  y = 62;

  for (const x of s.sections) {
    room(8); ink(11); doc.text(doc.splitTextToSize(x.title, 60)[0], M, y); doc.setFillColor(230, 231, 235); doc.rect(82, y - 3, 90, 3.4, 'F'); doc.setFillColor(35, 64, 196); doc.rect(82, y - 3, 90 * (x.score || 0) / 100, 3.4, 'F'); ink(11, 'bold'); doc.text(x.score == null ? '–' : x.score + '%', 194, y, { align: 'right' }); y += 7;
  }
  if (tasks.length) {
    y += 6; room(16); ink(15, 'bold'); doc.text('Tasks', M, y); y += 7;
    for (const t of tasks) { room(12); const top = y; para(t.title, M, 100, 11, 'bold'); const end = y; y = top; ink(10, 'normal', SOFT); doc.text(`${nameOf('people', t.personId, 'Nobody yet')}, due ${day(t.due) || 'any time'}`, 194, y, { align: 'right' }); y += 4.6; doc.text(STATES[t.status], 194, y, { align: 'right' }); y = Math.max(end, y) + 4; }
  }
  for (const sec of audit.sections) {
    y += 6; room(20); ink(15, 'bold'); doc.text(sec.title, M, y); y += 7;
    for (const q of sec.questions) {
      const a = audit.answers[q.id], v = verdict(q, a); room(9);
      const top = y, page = doc.getNumberOfPages(); ink(11, 'bold', v === 'fail' ? RED : v === 'pass' ? GREEN : SOFT); if (q.type !== 'text' || a?.na) doc.text(shown(q, a), 194, top, { align: 'right' });
      para(q.text + (q.critical ? ' (critical)' : ''), M, W - 34, 11);
      if (q.type === 'text' && !a?.na && a?.v) para(a.v, M + 4, W - 8, 10.5, 'normal', SOFT);
      if (a?.note) para('Note: ' + a.note, M + 4, W - 8, 10.5, 'normal', SOFT);
      let x = M + 4, tall = 0;
      for (const ref of a?.photos || []) { const p = await picture(ref); if (!p) { para('A photo could not be loaded.', M + 4, W - 8, 10, 'normal', SOFT); continue; } const h = 36, w = Math.min(64, p.w / p.h * h); if (x + w > 194) { x = M + 4; y += tall + 3; } if (x === M + 4) room(h + 4); doc.addImage(p.data, 'JPEG', x, y, w, h); x += w + 3; tall = h; }
      y += tall ? tall + 4 : 2; doc.setDrawColor(222, 223, 227); doc.line(M, y - 1, 194, y - 1); y += 4;
    }
  }
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) { doc.setPage(i); ink(9, 'normal', SOFT); doc.text(`${place}, ${audit.templateName}, ${dayKey(audit.doneAt)}`, M, 290); doc.text(`Page ${i} of ${n}`, 194, 290, { align: 'right' }); }
  const file = `${place} ${audit.templateName} ${dayKey(audit.doneAt)}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[^\w -]/g, '').trim().replace(/ +/g, '-').toLowerCase();
  return saveFile((file || 'audit') + '.pdf', doc.output('blob'));
}
