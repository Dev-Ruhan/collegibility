# Collegibility: shared app and Chrome extension

> This folder is the source for all four versions. The website, Android and iOS builds are made from it (see the README one level up). The folder keeps its old name so an already installed extension keeps its data.

A Chrome extension for high schoolers. Click the toolbar icon and a full-page app opens where you enter your GPA, SAT and PSAT scores, AP classes, grades (or import them from a report card PDF), extracurriculars, clubs and nonprofit work, and pick the colleges you like. It shows whether you meet each college's standards and estimates where you are most likely to get in.

- **Private.** Everything is stored on your computer (`chrome.storage.local`). No account, no server, no network requests, no analytics. The only permission is `storage`.
- **Honest.** It is a rough guide built from public averages, not a prediction (see "What the numbers mean").

## Install

1. Unzip the project so `manifest.json` is directly inside the folder.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the folder.
4. Pin the extension, then click its icon. The app opens in a tab (clicking again returns to the same tab).

Needs Chrome 111 or newer. After editing files, click the reload arrow on the extension's card.

## Tabs

| Tab | What it does |
| --- | --- |
| **Profile & GPA** | Home state, grade, unweighted GPA (compared with colleges) and optional weighted GPA. One click fills GPA from your Grades tab. |
| **SAT** | Import a score report PDF or pasted text, or type scores. Every sitting with Reading & Writing and Math. Totals are added for you; best sitting and superscore are shown. Total-only entry works too. |
| **PSAT** | PSAT/NMSQT, PSAT 10 or PSAT 8/9. Gives a rough SAT projection, used only if you have no SAT. |
| **Grades** | Every class with level (Regular, Honors, AP, IB, Dual enrollment), grade (letter or %), year and credits. Calculates unweighted and weighted GPA and GPA by grade. Blank grade = in progress (counts for rigor, not GPA). |
| **Report card (PDF)** | Upload a PDF; classes and grades are extracted, shown in an editable review table, and imported only when you confirm. |
| **AP classes** | A dropdown of every College Board AP course (plus "Other AP course") with year, class grade and exam score. AP classes also appear on Grades, so you enter them once. |
| **Activities** | Extracurriculars, clubs, nonprofit/volunteering, jobs, other. Role, level of recognition, grades involved, hours and weeks. Produces an activity index. |
| **Preferred colleges** | Pick colleges (type to search 70+, or add your own with its numbers). Next to each: a **Meets standards / Within reach / Below standards** badge and an estimated chance. Select one to see the SAT range with your score marked and a check of SAT, GPA, course rigor and activities. |
| **Scholarships** | For each preferred college: merit scholarships, who can get them and a link to the official site, plus state programs such as Bright Futures. |
| **My matches** | Every college ranked by estimated chance, grouped Likely / Target / Reach / Long shot, with search, type, state and "only where I meet standards" filters. |

Your data can be exported to a JSON file, imported again, or erased from the header.

## The report card PDF reader

Runs entirely in the page with a small built-in PDF reader (`lib/pdf-text.js`), no libraries and no uploads. It rebuilds table rows from text positions, so a row such as `AP Calculus AB   Nguyen, T.   A   A-   94` becomes a class with its grades. The last grade in the row (usually the final) is used; any other grades found are shown beside it.

- Works with PDFs that contain real text (most school portals and printed-to-PDF pages), including compressed and object-stream PDFs and common font encodings. Tested with PDFs from Chromium and ReportLab.
- **Cannot read scanned or photographed paper cards** (no OCR) or password-protected PDFs. It says so instead of guessing.
- Layouts vary by school. That is why the result is an editable review table and nothing is imported until you click Import. Please check every row.
- Works out which grade (9 to 12) each class was taken in from headings, school years, a grade-level column or side-by-side years. When the PDF does not say, the year is left blank for you to choose.
- Recognises AP nicknames (APUSH, AP Calc BC, AP Lang...), Honors/Pre-AP/IB/dual-enrollment from the course name, and a "Grade Level" line for the year. The PDF itself is never saved.

## What the numbers mean

Each college is compared with its typical admitted student (`lib/model.js`, all constants visible):

1. **Standards check.** SAT vs the middle 50%, unweighted GPA vs the typical admitted GPA, course rigor vs what that selectivity band usually shows, activity index vs a target. Academics decide the verdict; weak activities can only soften "meets" to "within reach".
2. **Estimated chance.** One combined score `z` (0 = like the typical admitted student) shifts the odds from the college's acceptance rate: `logit(p) = logit(rate) + 1.15 × (z + 0.9)`. In-state applicants get a boost at public universities. Selective schools are capped: `cap = min(95%, 15% + 4 × rate)`, so nobody is a lock at a 5% school.
3. **Categories.** Likely ≥ 75%, Target 40–75%, Reach 15–40%, Long shot under 15%.
4. SAT is ignored at test-blind colleges (the University of California and CSU schools in the list). If you have only a PSAT, a conservative projection is used and flagged. A real SAT always replaces it.

**It cannot see** essays, recommendations, interviews, hooks, athletic recruitment, financial aid, major, demonstrated interest or school-specific rules (for example UT Austin's top-10% rule). Use it to build a balanced list, not to decide where to apply or to rule a college out.

**College data is approximate.** The figures in `data/colleges.js` are rounded numbers meant to reflect recent admitted classes. They were written from general knowledge, **not fetched live or checked against each Common Data Set**, and they change every year, so some will be off. Check the college's own Common Data Set (Section C) before relying on a number, and edit or add colleges in the app with the real figures. Test-optional and test-required policies change often and are not tracked, except for the schools that ignore scores entirely.

## Files

```
manifest.json        MV3, permission: storage only
background.js        Opens (or refocuses) the app tab on icon click
app.html/.css/.js    The app UI (tabs, forms, results)
app-config.js        Public support email and publisher name
privacy/support.html Public pages the stores require
lib/platform.js      The only file that knows if it runs as extension, website or phone app
lib/model.js         SAT/PSAT handling, rigor, standards check, chance estimate, ranking
lib/gpa.js           Grade parsing and GPA math
lib/activities.js    Activity scoring
lib/pdf-text.js      Dependency-free PDF text reader
lib/report-card.js   Turns PDF text lines into course rows
lib/sat-report.js    Finds SAT/PSAT scores in a score report
data/colleges.js     Approximate college profiles
data/ap-courses.js   AP course list with nicknames
data/scholarships.js Scholarships by college (update every fall)
tests/               Unit tests (node:test) and a real-Chromium end-to-end test
scripts/             Generates the test PDFs
```

## Tests

```
npm test                          # unit tests, Node 20+, no dependencies
python tests/e2e/run_e2e.py       # real Chromium; pip install playwright && playwright install chromium
```

Unit tests cover GPA math, SAT superscore, PSAT projection, model properties (stronger profile never scores lower; more selective never easier; selective-school cap; test-blind handling; in-state), the standards verdict, the dataset, activity scoring, PDF extraction on three fixture PDFs, report-card parsing, AP matching, and failure handling (scanned, fake, truncated and encrypted PDFs).

The end-to-end test loads the unpacked extension, enters data in every tab, adds APs from the dropdown, uploads a PDF, imports and edits classes, adds and compares colleges (including a custom one), uses the match filters, checks persistence across a reload, theme, export/import/erase, and asserts the app made no network requests and logged no errors. The toolbar-icon click itself cannot be automated; open `chrome-extension://<id>/app.html` to test.

## Roadmap

- Test-optional/required policy per college and a "should I submit my score?" hint.
- ACT scores and an ACT-to-SAT concordance.
- Class rank, school profile and in-state flagship rules (e.g. top-10% automatic admission).
- Scholarship and net-price notes; essay and deadline checklist per college.
- Community-maintained college data file with a "last updated" date per school.
- OCR for scanned report cards (an on-device model, opt-in).
