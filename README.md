# Moonreport

Store audits for chains of shops, cafés and restaurants. Walk a location with a checklist, get a score, and every failed check becomes a task with an owner, a due date and photo proof.

- **Overview**: score per location, trend, checks that fail most, late tasks, visits due
- **Audits**: pass/fail, 1 to 5 ratings, number ranges, written answers and photos. Answers save as you go. PDF reports
- **Tasks**: to do, being fixed, to approve, done. A photo is needed before a fix can be approved
- **Repairs**: report broken things and track who is fixing them
- **Schedule**: daily, weekly and monthly visits
- **Checklists**: build your own, with weights, critical checks and pass marks

## Run it

```bash
npm start
```

Then open http://localhost:4173. There is no build step, so any static host works.

```bash
npm test
```

## Where data lives

`js/store.js` is the only file that touches storage. Published as a Claude artifact, it uses the page's shared database. Anywhere else it uses IndexedDB, so **data stays in that one browser**. There are no accounts yet: "You are" is a name picker, not a login. Sharing data between people on your own hosting needs a backend with real logins behind `store.js`.

## Files

| Path | What it is |
|---|---|
| `js/logic.js` | Scoring, tasks from failures, schedule, dashboard numbers. Pure and tested |
| `js/store.js` | Storage, photos, file saving |
| `js/audits.js`, `tasks.js`, `checklists.js`, `places.js`, `overview.js` | Screens |
| `js/templates.js`, `js/sample.js` | Ready-made checklists and the made-up sample chain |
| `js/pdf.js` | PDF report |
| `vendor/`, `fonts/` | Preact + htm, jsPDF, Barlow (OFL) |
