/*
 * app.js — Collegibility UI. Everything runs locally; the profile is saved by lib/platform.js
 * (chrome.storage.local in the extension, localStorage on the web, Preferences in the phone apps).
 * All user-provided text is inserted with textContent (never as HTML).
 */
(() => {
  'use strict';

  const { COLLEGES, US_STATES } = CollegeData;
  const YEARS = ['9', '10', '11', '12'];
  const TABS = [
    { id: 'profile', label: 'Profile & GPA', hue: 0, group: 'profile' },
    { id: 'sat', label: 'SAT', hue: 1, group: 'scores' },
    { id: 'psat', label: 'PSAT', hue: 2, group: 'scores' },
    { id: 'grades', label: 'Grades', hue: 3, group: 'classes' },
    { id: 'report', label: 'Report card (PDF)', hue: 4, group: 'classes' },
    { id: 'ap', label: 'AP classes', hue: 5, group: 'classes' },
    { id: 'activities', label: 'Activities', hue: 0, group: 'activities' },
    { id: 'colleges', label: 'Preferred colleges', hue: 1, group: 'colleges' },
    { id: 'matches', label: 'My matches', hue: 2, group: 'colleges' },
    { id: 'scholarships', label: 'Scholarships', hue: 3, group: 'colleges' }
  ];
  // Phones show these five in a bar at the bottom; the tabs of the chosen one appear at the top.
  const GROUPS = [
    { id: 'profile', label: 'Profile', icon: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4.5 20c.8-3.6 3.8-5.5 7.5-5.5s6.7 1.9 7.5 5.5' },
    { id: 'scores', label: 'Scores', icon: 'M5 20v-7M12 20V5M19 20v-11' },
    { id: 'classes', label: 'Classes', icon: 'M12 6.5C10 5 7.5 4.5 4 4.5v13c3.5 0 6 .5 8 2 2-1.5 4.5-2 8-2v-13c-3.5 0-6 .5-8 2Zm0 0v13' },
    { id: 'activities', label: 'Activities', icon: 'm12 4 2.4 5 5.6.7-4.1 3.8 1.1 5.5-5-2.8-5 2.8 1.1-5.5L4 9.7 9.6 9 12 4Z' },
    { id: 'colleges', label: 'Colleges', icon: 'M3.5 9.5 12 5l8.5 4.5L12 14 3.5 9.5Zm3.5 2V16c1.4 1.3 3 2 5 2s3.6-.7 5-2v-4.5M20.5 9.5V15' }
  ];

  /* ---------- profile + storage ---------- */

  const uid = () => Math.random().toString(36).slice(2, 10);

  function defaultProfile() {
    return {
      v: 1,
      student: { state: '', grade: '', gpaUW: '', gpaW: '' },
      sat: [],
      psat: { type: 'nmsqt', year: '', ebrw: '', math: '', total: '' },
      courses: [],
      activities: [],
      colleges: [],
      customColleges: [],
      ui: { theme: 'auto', tab: 'profile', year: '' }
    };
  }

  const str = (v, max) => (typeof v === 'string' || typeof v === 'number' ? String(v).slice(0, max || 80) : '');
  const numStr = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? String(n) : ''; };
  const oneOf = (v, list, dflt) => (list.includes(v) ? v : dflt);

  /** Rebuilds a profile from untrusted data (storage or an imported file) so the UI can rely on its shape. */
  function normalize(p) {
    const d = defaultProfile();
    if (!p || typeof p !== 'object') return d;
    const s = p.student || {};
    d.student = { state: oneOf(s.state, ['', ...US_STATES], ''), grade: oneOf(String(s.grade || ''), ['', '9', '10', '11', '12', 'other'], ''), gpaUW: numStr(s.gpaUW), gpaW: numStr(s.gpaW) };
    d.sat = (Array.isArray(p.sat) ? p.sat : []).slice(0, 12).map((a) => ({ id: str(a.id, 12) || uid(), date: str(a.date, 7), ebrw: numStr(a.ebrw), math: numStr(a.math), total: numStr(a.total) }));
    const ps = p.psat || {};
    d.psat = { type: oneOf(ps.type, ['nmsqt', '10', '89'], 'nmsqt'), year: str(ps.year, 4), ebrw: numStr(ps.ebrw), math: numStr(ps.math), total: numStr(ps.total) };
    d.courses = (Array.isArray(p.courses) ? p.courses : []).slice(0, 120).map((c) => ({
      id: str(c.id, 12) || uid(), name: str(c.name, 90), level: oneOf(c.level, GPA.LEVELS, 'Regular'), grade: str(c.grade, 6),
      year: oneOf(String(c.year || ''), ['', ...YEARS], ''), credits: numStr(c.credits) || '1', exam: oneOf(String(c.exam || ''), ['', '1', '2', '3', '4', '5'], '')
    }));
    d.activities = (Array.isArray(p.activities) ? p.activities : []).slice(0, 60).map((a) => ({
      id: str(a.id, 12) || uid(), kind: oneOf(a.kind, Activities.KINDS.map((k) => k[0]), 'extracurricular'), name: str(a.name, 80),
      role: oneOf(a.role, Activities.ROLES.map((r) => r[0]), 'member'), level: oneOf(a.level, Activities.LEVELS.map((l) => l[0]), 'school'),
      years: (Array.isArray(a.years) ? a.years : []).map(Number).filter((y) => y >= 9 && y <= 12), hours: numStr(a.hours), weeks: numStr(a.weeks)
    }));
    d.customColleges = (Array.isArray(p.customColleges) ? p.customColleges : []).slice(0, 30).map((c) => {
      const accept = parseFloat(c.accept);
      return {
        id: str(c.id, 20) || 'c' + uid(), name: str(c.name, 80) || 'Custom college', state: oneOf(c.state, ['', ...US_STATES], ''), control: c.control === 'Public' ? 'Public' : 'Private',
        accept: accept > 0 && accept < 1 ? accept : 0.5, sat25: parseInt(c.sat25, 10) || null, sat75: parseInt(c.sat75, 10) || null,
        gpa: clampNum(parseFloat(c.gpa), 2, 4, 3.5), blind: Boolean(c.blind), custom: true
      };
    });
    d.colleges = (Array.isArray(p.colleges) ? p.colleges : []).map((x) => str(x, 20)).filter(Boolean).slice(0, 40);
    const ui = p.ui || {};
    d.ui = { theme: oneOf(ui.theme, ['auto', 'light', 'dark'], 'auto'), tab: oneOf(ui.tab, TABS.map((t) => t.id), 'profile'), year: oneOf(String(ui.year || ''), ['', ...YEARS], '') };
    return d;
  }
  const clampNum = (n, lo, hi, dflt) => (Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt);

  const store = Platform.storage;

  let profile = defaultProfile();
  let saveTimer = null;
  function flush() { if (saveTimer == null) return; clearTimeout(saveTimer); saveTimer = null; store.set(profile); }
  function save() { clearTimeout(saveTimer); saveTimer = setTimeout(flush, 250); }
  // Phones can close an app without warning, so anything unsaved is written as soon as it leaves the screen.
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
  window.addEventListener('pagehide', flush);

  const allColleges = () => COLLEGES.concat(profile.customColleges);
  const collegeById = (id) => allColleges().find((c) => c.id === id);

  /* ---------- DOM helpers ---------- */

  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'style') for (const [sk, sv] of Object.entries(v)) el.style.setProperty(sk, sv);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    return el;
  }

  const $panel = document.getElementById('panel');
  const $nav = document.getElementById('nav');
  const $summary = document.getElementById('summary');
  const $toast = document.getElementById('toast');
  const $mobnav = document.getElementById('mobnav');
  const REDUCE = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let toastTimer = null;
  function toast(msg) {
    $toast.textContent = msg; $toast.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => $toast.classList.remove('show'), 3200);
  }

  function field(label, control, hint, cls) {
    return h('label', { class: 'field ' + (cls || '') }, h('span', { class: 'flabel', text: label }), control, hint ? h('span', { class: 'hint', text: hint }) : null);
  }
  function input(obj, key, o) {
    const opt = o || {};
    const el = h('input', { type: opt.type || 'text', placeholder: opt.placeholder, min: opt.min, max: opt.max, step: opt.step, maxlength: opt.maxlength, inputmode: opt.inputmode, list: opt.list, 'aria-label': opt['aria-label'] });
    el.value = obj[key] == null ? '' : obj[key];
    el.addEventListener('input', () => { obj[key] = el.value; save(); refreshSummary(); if (opt.onInput) opt.onInput(el.value); });
    return el;
  }
  function select(options, value, onChange, label) {
    const el = h('select', { 'aria-label': label }, options.map(([v, t]) => h('option', { value: v, selected: v === value, text: t })));
    el.addEventListener('change', () => onChange(el.value));
    return el;
  }
  const yearOptions = (blank) => (blank ? [['', blank]] : []).concat(YEARS.map((y) => [y, 'Grade ' + y]));
  const card = (title, ...kids) => h('div', { class: 'card' }, title ? h('h3', { text: title }) : null, kids);
  const note = (text, cls) => h('p', { class: 'note ' + (cls || ''), text });
  const fmt = (n, d) => (n == null ? '\u2014' : Number(n).toFixed(d == null ? 2 : d));
  const pct = (p) => (p < 0.1 ? '<10%' : p >= 0.95 ? '95%' : Math.round(p * 20) * 5 + '%');

  /* ---------- summary strip ---------- */

  function chip(label, value, sub, hue) {
    return h('div', { class: 'chip hue-' + hue }, h('span', { class: 'clabel', text: label }), h('span', { class: 'cvalue', text: value }), sub ? h('span', { class: 'csub', text: sub }) : null);
  }

  function completeness(st) {
    const checks = [
      ['GPA', st.gpaUW != null], ['SAT or PSAT', st.sat.value != null], ['Classes', st.hasCourses],
      ['Activities', st.hasActivities], ['Preferred colleges', profile.colleges.length > 0]
    ];
    return checks;
  }

  function refreshSummary() {
    const st = Model.buildStudent(profile);
    const checks = completeness(st);
    const done = checks.filter((c) => c[1]).length;
    $summary.textContent = '';
    $summary.append(
      chip('GPA', st.gpaUW != null ? st.gpaUW.toFixed(2) : '\u2014', st.gpaW != null ? 'weighted ' + st.gpaW.toFixed(2) : 'unweighted', 0),
      chip('SAT', st.sat.value != null ? String(st.sat.value) : '\u2014', st.sat.source === 'psat' ? 'projected from PSAT' : st.sat.source === 'sat' ? 'best / superscore' : 'not added', 1),
      chip('AP classes', String(st.rigor.ap), st.rigor.examAvg != null ? 'avg exam ' + st.rigor.examAvg : 'courses', 5),
      chip('Activities', String(st.ec.index), st.ec.tier, 4),
      h('div', { class: 'chip progress', title: checks.map((c) => (c[1] ? '\u2713 ' : '\u2022 ') + c[0]).join('\n') },
        h('span', { class: 'clabel', text: 'Profile' }), h('span', { class: 'cvalue', text: done + '/5' }),
        h('span', { class: 'bar' }, h('span', { class: 'fill', style: { width: (done / 5) * 100 + '%' } })))
    );
    // tab check marks
    const doneByTab = { profile: st.gpaUW != null, sat: profile.sat.length > 0 && Model.satSummary(profile.sat).value != null, psat: Model.psatProjection(profile.psat) != null, grades: st.hasCourses, report: false, ap: st.rigor.ap > 0, activities: st.hasActivities, colleges: profile.colleges.length > 0, matches: false, scholarships: false };
    for (const t of TABS) {
      const b = document.getElementById('tab-' + t.id);
      if (b) b.classList.toggle('done', Boolean(doneByTab[t.id]));
    }
  }

  /* ---------- navigation ---------- */

  function buildNav() {
    $nav.textContent = '';
    TABS.forEach((t, i) => {
      const b = h('button', { type: 'button', role: 'tab', id: 'tab-' + t.id, class: 'tab hue-' + t.hue, 'data-group': t.group, 'aria-controls': 'panel', onclick: () => showTab(t.id) },
        h('span', { class: 'dot', 'aria-hidden': 'true' }), h('span', { class: 'tlabel', text: t.label }), h('span', { class: 'tick', 'aria-hidden': 'true', text: '\u2713' }));
      b.addEventListener('keydown', (e) => {
        const k = e.key;
        if (!['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(k)) return;
        e.preventDefault();
        const n = k === 'Home' ? 0 : k === 'End' ? TABS.length - 1 : (i + (k === 'ArrowDown' || k === 'ArrowRight' ? 1 : -1) + TABS.length) % TABS.length;
        document.getElementById('tab-' + TABS[n].id).focus(); showTab(TABS[n].id);
      });
      $nav.append(b);
    });
    $mobnav.textContent = '';
    for (const g of GROUPS) {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true');
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', g.icon); svg.append(path);
      $mobnav.append(h('button', { type: 'button', class: 'mob', 'data-group': g.id, onclick: () => showTab(lastInGroup[g.id] || TABS.find((t) => t.group === g.id).id) }, svg, h('span', { text: g.label })));
    }
  }
  const lastInGroup = {};
  const backStack = [];

  let currentTab = null;
  function showTab(id, instant, isBack) {
    const go = () => {
      if (!isBack && currentTab && currentTab !== id) { backStack.push(currentTab); if (backStack.length > 30) backStack.shift(); }
      const group = TABS.find((t) => t.id === id).group;
      lastInGroup[group] = id;
      $nav.dataset.count = String(TABS.filter((t) => t.group === group).length);
      currentTab = id; profile.ui.tab = id; save();
      for (const t of TABS) { const b = document.getElementById('tab-' + t.id); b.setAttribute('aria-selected', String(t.id === id)); b.tabIndex = t.id === id ? 0 : -1; b.classList.toggle('ingroup', t.group === group); }
      for (const b of $mobnav.children) { if (b.dataset.group === group) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
      $panel.setAttribute('aria-labelledby', 'tab-' + id);
      renderPanel();
      $panel.classList.remove('leaving');
      window.scrollTo({ top: 0 });
    };
    if (instant || REDUCE || currentTab == null || currentTab === id) { go(); return; }
    $panel.classList.add('leaving');
    setTimeout(go, 130);
  }

  function renderPanel() {
    $panel.textContent = '';
    const fn = RENDERERS[currentTab];
    $panel.append(fn());
    [...$panel.firstChild.children].forEach((el, i) => el.style.setProperty('--i', Math.min(i, 8)));
    // On phones each table row becomes a small card, so every cell carries its column name.
    for (const table of $panel.querySelectorAll('table.grid')) {
      const heads = [...table.querySelectorAll('th')].map((th) => th.textContent);
      for (const tr of table.querySelectorAll('tbody tr')) [...tr.children].forEach((td, i) => { td.dataset.l = heads[i] || ''; });
    }
    refreshSummary();
  }

  const RENDERERS = {};

  /* ---------- tab: Profile & GPA ---------- */

  RENDERERS.profile = () => {
    const calc = GPA.compute(profile.courses);
    const st = profile.student;
    const computedNote = h('p', { class: 'note' });
    const refreshComputed = () => {
      const c = GPA.compute(profile.courses);
      computedNote.textContent = c.counted ? `From your Grades tab: ${fmt(c.uw)} unweighted, ${fmt(c.w)} weighted (${c.counted} graded classes).` : 'Add classes with grades on the Grades tab and your GPA can be calculated for you.';
    };
    refreshComputed();
    return h('div', { class: 'stack' },
      h('h2', { text: 'Profile & GPA' }),
      note(`Start here. Everything stays on ${Platform.place}: nothing is uploaded, and there are no accounts.`),
      card('About you',
        h('div', { class: 'grid2' },
          field('Home state', select([['', 'Choose\u2026']].concat(US_STATES.map((s) => [s, s])), st.state, (v) => { st.state = v; save(); refreshSummary(); }, 'Home state'), 'Public universities usually admit in-state students at higher rates.'),
          field('Current grade', select([['', 'Choose\u2026'], ['9', '9th'], ['10', '10th'], ['11', '11th'], ['12', '12th'], ['other', 'Other']], st.grade, (v) => { st.grade = v; save(); }, 'Current grade')))),
      card('GPA',
        h('div', { class: 'grid2' },
          field('Unweighted GPA (4.0 scale)', input(st, 'gpaUW', { type: 'number', min: 0, max: 4.5, step: 0.01, placeholder: 'e.g. 3.85' }), 'This is the number compared with colleges.'),
          field('Weighted GPA (optional)', input(st, 'gpaW', { type: 'number', min: 0, max: 6.5, step: 0.01, placeholder: 'e.g. 4.31' }), 'Shown for reference; weighting differs between schools.')),
        computedNote,
        h('div', { class: 'row' },
          h('button', { type: 'button', class: 'btn', onclick: () => {
            const c = GPA.compute(profile.courses);
            if (!c.counted) { toast('No graded classes yet. Add some on the Grades tab.'); return; }
            st.gpaUW = String(c.uw); st.gpaW = String(c.w); save(); renderPanel(); toast('GPA filled in from your grades.');
          }, text: 'Use the GPA calculated from my grades' }))),
      card('How your info is used',
        h('ul', { class: 'plain' },
          h('li', { text: 'GPA, SAT (or a PSAT projection), course rigor and activities are compared with each college\u2019s typical admitted student.' }),
          h('li', { text: 'Add colleges on the Preferred colleges tab to see side-by-side whether you meet their standards.' }),
          h('li', { text: 'The My matches tab ranks every college in the list by estimated chance.' }))));
  };

  /* ---------- shared: choosing a PDF ---------- */

  const pdfProblem = (file) => (file.size > 15 * 1024 * 1024 ? 'That file is over 15 MB. Try a smaller PDF.' : !/pdf$/i.test(file.type) && !/\.pdf$/i.test(file.name) ? 'Please choose a PDF file.' : '');
  function pdfPicker(id, title, onFile) {
    const fileInput = h('input', { type: 'file', accept: 'application/pdf,.pdf', id, class: 'sr' });
    const drop = h('label', { class: 'drop', for: id, tabindex: '0' },
      h('strong', { text: title }), h('span', { text: (window.matchMedia('(hover: none)').matches ? '' : 'or drop it here. ') + `It is read on ${Platform.place} and never uploaded or saved.` }));
    drop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); } });
    ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
    ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
    drop.addEventListener('drop', (e) => { const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]; if (f) onFile(f); });
    fileInput.addEventListener('change', () => { if (fileInput.files[0]) onFile(fileInput.files[0]); });
    return [fileInput, drop];
  }

  /* ---------- tab: SAT ---------- */

  const satImport = { status: '', kind: 'sat', rows: [], checked: true };
  const PSAT_NAMES = { nmsqt: 'PSAT/NMSQT', '10': 'PSAT 10', '89': 'PSAT 8/9' };

  function readScores(lines) {
    const found = SatReport.parse(lines);
    satImport.kind = found.kind; satImport.checked = found.checked;
    satImport.rows = found.sittings.map((x) => ({ date: x.date, ebrw: numStr(x.ebrw), math: numStr(x.math), total: numStr(x.total) }));
    satImport.status = satImport.rows.length ? '' : 'No SAT scores were found. Check that this is your score report, or type the scores under Your sittings.';
    renderPanel();
  }
  const clearSatImport = (status) => { satImport.rows = []; satImport.status = status || ''; };

  /** Saves the reviewed scores. A sitting already on the list is updated instead of added twice. */
  function saveScores() {
    if (satImport.kind !== 'sat') {
      const x = satImport.rows[0];
      profile.psat = { type: satImport.kind, year: x.date.slice(0, 4), ebrw: x.ebrw, math: x.math, total: x.ebrw && x.math ? '' : x.total };
      save(); clearSatImport(); showTab('psat'); toast('PSAT score saved.');
      return;
    }
    let added = 0, updated = 0;
    const total = (a) => (Number(a.ebrw) && Number(a.math) ? Number(a.ebrw) + Number(a.math) : Number(a.total) || 0);
    for (const x of satImport.rows) {
      if (!total(x)) continue;
      const old = profile.sat.find((a) => (total(a) === total(x) && (!a.date || !x.date || a.date === x.date)) || (!total(a) && !a.ebrw && !a.math && !a.date));
      const now = { date: x.date, ebrw: x.ebrw, math: x.math, total: x.ebrw && x.math ? '' : x.total };
      if (old) {
        const blank = !total(old);
        for (const [k, v] of Object.entries(now)) if (v) old[k] = v;
        if (now.ebrw && now.math) old.total = '';
        if (blank) added++; else updated++;
      } else if (profile.sat.length < 12) { profile.sat.push(Object.assign({ id: uid() }, now)); added++; }
    }
    save(); clearSatImport(added ? `Added ${added} sitting${added === 1 ? '' : 's'}.` : updated ? 'That score was already on your list.' : 'Nothing was added.');
    renderPanel(); toast(satImport.status);
  }

  function satImportCard() {
    const handle = async (file) => {
      const problem = pdfProblem(file);
      if (problem) { clearSatImport(problem); renderPanel(); return; }
      clearSatImport('Reading ' + file.name + '\u2026'); renderPanel();
      const r = await PdfText.extractPdf(await file.arrayBuffer());
      if (currentTab !== 'sat') { clearSatImport(); return; }
      if (!r.ok || !r.lines.length) { clearSatImport(r.error || 'This PDF is a picture, so its text cannot be read. Type the scores under Your sittings.'); renderPanel(); return; }
      readScores(r.lines);
    };
    const psat = satImport.kind !== 'sat';
    const lim = { sat: [200, 800], nmsqt: [160, 760], '10': [160, 760], '89': [120, 720] }[satImport.kind];
    let review = null;
    if (satImport.rows.length) {
      const rows = psat ? satImport.rows.slice(0, 1) : satImport.rows;
      const cell = (x, key, label, o) => { const el = h('input', Object.assign({ 'aria-label': label }, o)); el.value = x[key]; el.addEventListener('input', () => { x[key] = el.value; if (x.ebrw && x.math) x.total = String(Number(x.ebrw) + Number(x.math)); if (x.sum) x.sum.textContent = x.ebrw && x.math ? x.total : '\u2014'; }); return el; };
      const num = (lo, hi) => ({ type: 'number', min: lo, max: hi, step: 10 });
      review = h('div', { class: 'satreview' },
        h('h4', { text: psat ? `This looks like a ${PSAT_NAMES[satImport.kind]} report` : 'Is this right?' }),
        note(psat ? 'It will be saved on the PSAT tab, replacing any PSAT score there, not as an SAT score.' : 'Fix anything that looks wrong, then add it.'),
        satImport.checked ? null : note('The scores could not be checked against a printed total, so please compare them with your report.', 'warn'),
        h('div', { class: 'tablewrap' }, h('table', { class: 'grid' }, h('thead', {}, h('tr', {}, ['Date', 'Reading & Writing', 'Math', 'Total', ''].map((t) => h('th', { text: t })))),
          h('tbody', {}, rows.map((x) => h('tr', { class: 'rowin' },
            h('td', {}, cell(x, 'date', 'Imported test date', { type: 'month', placeholder: 'YYYY-MM', maxlength: 7 })),
            h('td', {}, cell(x, 'ebrw', 'Imported Reading & Writing', num(lim[0], lim[1]))), h('td', {}, cell(x, 'math', 'Imported Math', num(lim[0], lim[1]))),
            h('td', {}, x.ebrw && x.math ? (x.sum = h('span', { class: 'computed', text: x.total })) : cell(x, 'total', 'Imported total', num(lim[0] * 2, lim[1] * 2))),
            h('td', {}, rows.length > 1 ? h('button', { type: 'button', class: 'icon', 'aria-label': 'Leave this one out', text: '\u00d7', onclick: () => { satImport.rows = satImport.rows.filter((y) => y !== x); renderPanel(); } }) : null)))))),
        h('div', { class: 'row' },
          h('button', { type: 'button', class: 'btn primary', text: psat ? 'Save as PSAT score' : rows.length === 1 ? 'Add this score' : `Add ${rows.length} scores`, onclick: saveScores }),
          h('button', { type: 'button', class: 'btn', text: 'Discard', onclick: () => { clearSatImport(); renderPanel(); } })));
    }
    const paste = h('textarea', { rows: 4, 'aria-label': 'Score page text', placeholder: 'Total Score 1400\nReading and Writing 690\nMath 710' });
    return card('Import a score report', pdfPicker('sat-file', 'Choose your SAT score report PDF', handle),
      satImport.status ? h('p', { class: 'status', role: 'status', text: satImport.status }) : null,
      review,
      h('details', { class: 'pastebox' }, h('summary', { text: 'No PDF? Paste the text instead' }), note('Copy the text of your score page and paste it here. Only the scores and test date are used.'), paste,
        h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn', text: 'Read scores', onclick: () => { if (!paste.value.trim()) { toast('Paste your score text first.'); return; } readScores(paste.value.slice(0, 50000).split(/\r?\n/)); } }))));
  }

  RENDERERS.sat = () => {
    const summary = h('div', { class: 'statrow' });
    const body = h('tbody');
    const refresh = () => {
      const s = Model.satSummary(profile.sat);
      summary.textContent = '';
      summary.append(
        chip('Best single sitting', s.single != null ? String(s.single) : '\u2014', '', 1),
        chip('Superscore', s.superscore != null ? String(s.superscore) : '\u2014', s.superscore != null ? 'best sections combined' : 'needs 2+ sittings with sections', 4),
        chip('Used for estimates', s.value != null ? String(s.value) : '\u2014', s.value != null ? (s.superscore != null && s.superscore >= s.single ? 'superscore' : 'best sitting') : 'add a score', 0));
    };
    const row = (a) => {
      const warn = h('span', { class: 'warn', role: 'status' });
      const computed = h('span', { class: 'computed' });
      const totalIn = h('input', { type: 'number', min: 400, max: 1600, step: 10, placeholder: 'total', 'aria-label': 'Total score' });
      totalIn.value = a.total;
      totalIn.addEventListener('input', () => { a.total = totalIn.value; save(); refreshSummary(); refresh(); });
      const upd = () => {
        const e = parseFloat(a.ebrw), m = parseFloat(a.math);
        const ok = (v) => Number.isInteger(v) && v >= 200 && v <= 800;
        const bad = (a.ebrw !== '' && !ok(e)) || (a.math !== '' && !ok(m));
        warn.textContent = bad ? 'Sections are 200\u2013800.' : '';
        if (ok(e) && ok(m)) { computed.textContent = String(e + m); computed.style.display = ''; totalIn.style.display = 'none'; }
        else { computed.textContent = ''; computed.style.display = 'none'; totalIn.style.display = ''; }
      };
      upd();
      const sec = (key, label) => input(a, key, { type: 'number', min: 200, max: 800, step: 10, placeholder: label, 'aria-label': label, onInput: () => { upd(); refresh(); } });
      return h('tr', { class: 'rowin' },
        h('td', {}, input(a, 'date', { type: 'month', placeholder: 'YYYY-MM', maxlength: 7, 'aria-label': 'Test date' })),
        h('td', {}, sec('ebrw', 'Reading & Writing')), h('td', {}, sec('math', 'Math')),
        h('td', {}, computed, totalIn, warn),
        h('td', {}, h('button', { type: 'button', class: 'icon', 'aria-label': 'Remove this sitting', onclick: () => { profile.sat = profile.sat.filter((x) => x !== a); save(); renderPanel(); }, text: '\u00d7' })));
    };
    profile.sat.forEach((a) => body.append(row(a)));
    refresh();
    return h('div', { class: 'stack' },
      h('h2', { text: 'SAT score' }),
      note('Import a score report, or add every sitting by hand. Enter the two section scores and the total is added for you. If you only know the total, leave the sections blank and type it.'),
      summary,
      satImportCard(),
      card('Your sittings',
        profile.sat.length ? h('div', { class: 'tablewrap' }, h('table', { class: 'grid' }, h('thead', {}, h('tr', {}, ['Date', 'Reading & Writing', 'Math', 'Total', ''].map((t) => h('th', { text: t })))), body)) : note('No SAT scores yet.'),
        h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn primary', onclick: () => { profile.sat.push({ id: uid(), date: '', ebrw: '', math: '', total: '' }); save(); renderPanel(); }, text: 'Add a sitting' }))),
      note('Many colleges superscore (take your best section scores across sittings), but not all do. A few don\u2019t consider the SAT at all.'));
  };

  /* ---------- tab: PSAT ---------- */

  RENDERERS.psat = () => {
    const ps = profile.psat;
    const out = h('div', { class: 'statrow' });
    const refresh = () => {
      const p = Model.psatProjection(ps);
      out.textContent = '';
      out.append(
        chip('PSAT total', p ? String(p.total) : '\u2014', ps.type === '89' ? 'scale 240\u20131440' : 'scale 320\u20131520', 2),
        chip('Rough SAT projection', p ? String(p.projected) : '\u2014', p ? 'used only if you have no SAT' : 'enter your scores', 4));
    };
    refresh();
    const secMax = ps.type === '89' ? [120, 720] : [160, 760];
    return h('div', { class: 'stack' },
      h('h2', { text: 'PSAT score' }),
      note('PSAT scores are used only to estimate your SAT when you have not taken it yet. A real SAT score always replaces the projection.'),
      out,
      card('Your PSAT',
        h('div', { class: 'grid3' },
          field('Which test', select([['nmsqt', 'PSAT/NMSQT (11th)'], ['10', 'PSAT 10'], ['89', 'PSAT 8/9']], ps.type, (v) => { ps.type = v; save(); renderPanel(); }, 'PSAT type')),
          field('Year taken', input(ps, 'year', { type: 'number', min: 2018, max: 2035, placeholder: '2025' })),
          h('span')),
        h('div', { class: 'grid3' },
          field('Reading & Writing', input(ps, 'ebrw', { type: 'number', min: secMax[0], max: secMax[1], step: 10, onInput: refresh }), `${secMax[0]}\u2013${secMax[1]}`),
          field('Math', input(ps, 'math', { type: 'number', min: secMax[0], max: secMax[1], step: 10, onInput: refresh }), `${secMax[0]}\u2013${secMax[1]}`),
          field('Total (if no sections)', input(ps, 'total', { type: 'number', min: 240, max: 1520, step: 10, onInput: refresh })))),
      note('The projection adds a conservative bump (about 50 points for the PSAT/NMSQT and PSAT 10, 120 for the PSAT 8/9). It is a rough guess, not a College Board conversion.'));
  };

  /* ---------- tab: Grades ---------- */

  function gpaCards(target) {
    const c = GPA.compute(profile.courses);
    target.textContent = '';
    target.append(chip('Unweighted GPA', fmt(c.uw), c.counted + ' graded classes', 0), chip('Weighted GPA', fmt(c.w), '+0.5 honors, +1.0 AP/IB/dual', 4), chip('Credits', String(c.credits || 0), 'graded', 3));
    const years = Object.keys(c.byYear).sort((a, b) => a - b);
    if (years.length) target.append(h('div', { class: 'chip wide' }, h('span', { class: 'clabel', text: 'By grade' }), h('span', { class: 'csub', text: years.map((y) => `${y}th: ${fmt(c.byYear[y].uw)}`).join('   ') })));
  }

  RENDERERS.grades = () => {
    const cards = h('div', { class: 'statrow' });
    const body = h('tbody');
    const refresh = () => { gpaCards(cards); };
    const row = (c) => h('tr', { class: 'rowin' },
      h('td', {}, input(c, 'name', { placeholder: 'Course name', maxlength: 90, 'aria-label': 'Course name', onInput: refresh })),
      h('td', {}, select(GPA.LEVELS.map((l) => [l, l]), c.level, (v) => { c.level = v; save(); refresh(); refreshSummary(); }, 'Course level')),
      h('td', {}, input(c, 'grade', { placeholder: 'A, B+, 92\u2026', maxlength: 6, 'aria-label': 'Grade', onInput: refresh })),
      h('td', {}, select(yearOptions('\u2014'), c.year, (v) => { c.year = v; save(); refresh(); }, 'Grade level of class')),
      h('td', {}, input(c, 'credits', { type: 'number', min: 0.25, max: 3, step: 0.25, 'aria-label': 'Credits', onInput: refresh })),
      h('td', {}, h('button', { type: 'button', class: 'icon', 'aria-label': 'Remove ' + (c.name || 'this class'), onclick: () => { profile.courses = profile.courses.filter((x) => x !== c); save(); renderPanel(); }, text: '\u00d7' })));
    profile.courses.forEach((c) => body.append(row(c)));
    refresh();
    return h('div', { class: 'stack' },
      h('h2', { text: 'Grades in classes' }),
      note('List your classes with final grades (letter or percent). Leave a grade blank for a class in progress: it still counts toward course rigor, just not GPA.'),
      cards,
      card('Your classes',
        profile.courses.length ? h('div', { class: 'tablewrap' }, h('table', { class: 'grid' }, h('thead', {}, h('tr', {}, ['Class', 'Level', 'Grade', 'Taken in', 'Credits', ''].map((t) => h('th', { text: t })))), body)) : note('No classes yet. Add them here, import them from a report card PDF, or add APs on the AP classes tab.'),
        h('div', { class: 'row' },
          h('button', { type: 'button', class: 'btn primary', onclick: () => { profile.courses.push({ id: uid(), name: '', level: 'Regular', grade: '', year: profile.ui.year || '', credits: '1', exam: '' }); save(); renderPanel(); }, text: 'Add a class' }),
          h('button', { type: 'button', class: 'btn', onclick: () => showTab('report'), text: 'Import from report card PDF' }),
          h('button', { type: 'button', class: 'btn', onclick: () => {
            const c = GPA.compute(profile.courses);
            if (!c.counted) { toast('Add at least one graded class first.'); return; }
            profile.student.gpaUW = String(c.uw); profile.student.gpaW = String(c.w); save(); refreshSummary(); toast('Profile GPA set to ' + c.uw.toFixed(2) + ' unweighted.');
          }, text: 'Use this as my GPA' }))),
      note('GPA uses the common 4.0 scale with plus/minus (A- = 3.7). Your school may calculate it differently, so you can always type your official GPA on the Profile tab.'));
  };

  /* ---------- tab: Report card (PDF) ---------- */

  const reportState = { status: '', warnings: [], rows: [], lines: [], skipped: [] };

  /** The class already on the list that an imported row should update: same name and year, or the same class and
   *  mark saved under a year this PDF does not list for it (an earlier import that got the year wrong). */
  function matchExisting(r) {
    const same = (x) => x.name.trim().toLowerCase() === r.name.trim().toLowerCase();
    const exact = profile.courses.find((x) => same(x) && x.year === r.year);
    if (exact) return exact;
    const inPdf = reportState.rows.filter(same);
    if (inPdf.length !== 1) return null;
    return profile.courses.find((x) => same(x) && (!r.year || !x.year || GPA.toLetter(x.grade) === GPA.toLetter(r.grade))) || null;
  }

  RENDERERS.report = () => {
    const picker = pdfPicker('pdf-file', 'Choose your report card PDF', handleFile);

    async function handleFile(file) {
      const problem = pdfProblem(file);
      if (problem) { reportState.status = problem; renderPanel(); return; }
      reportState.status = 'Reading ' + file.name + '\u2026'; reportState.rows = []; reportState.lines = []; renderPanel();
      const r = await PdfText.extractPdf(await file.arrayBuffer());
      reportState.warnings = r.warnings || [];
      if (!r.ok) { reportState.status = r.error; renderPanel(); return; }
      const parsed = ReportCard.parse(r.lines);
      reportState.lines = r.lines; reportState.skipped = parsed.skipped;
      reportState.rows = parsed.courses.map((c) => ({
        keep: true,
        name: c.name, level: c.level, grade: c.grade, year: c.year || '', grades: c.grades
      }));
      // Leave out rows that would change nothing.
      for (const r of reportState.rows) { const x = matchExisting(r); if (x && (!r.year || x.year === r.year)) r.keep = false; }
      reportState.status = parsed.courses.length ? `Found ${parsed.courses.length} possible classes. Check them below, fix anything that looks wrong, then import.` : 'The PDF was read, but no class rows were recognised. You can still add classes by hand on the Grades tab.';
      renderPanel();
    }

    const review = [];
    if (reportState.rows.length) {
      const body = h('tbody');
      const moveHint = (r) => { const x = matchExisting(r); return x && x.year && r.year && x.year !== r.year ? h('span', { class: 'hint', text: `on your list as grade ${x.year}; will be corrected` }) : null; };
      reportState.rows.forEach((r) => {
        body.append(h('tr', { class: 'rowin' },
          h('td', {}, h('input', { type: 'checkbox', checked: r.keep, 'aria-label': 'Import ' + r.name, onchange: (e) => { r.keep = e.target.checked; updateBtn(); } })),
          h('td', {}, input(r, 'name', { maxlength: 90, 'aria-label': 'Course name' })),
          h('td', {}, select(GPA.LEVELS.map((l) => [l, l]), r.level, (v) => { r.level = v; }, 'Level')),
          h('td', {}, input(r, 'grade', { maxlength: 6, 'aria-label': 'Grade' }), r.grades.length > 1 ? h('span', { class: 'hint', text: 'found: ' + r.grades.join(', ') }) : null),
          h('td', {}, select(yearOptions('\u2014'), r.year, (v) => { r.year = v; renderPanel(); }, 'Grade level'), moveHint(r))));
      });
      const btn = h('button', { type: 'button', class: 'btn primary' });
      const blank = reportState.rows.filter((r) => !r.year).length;
      const counts = YEARS.map((y) => [y, reportState.rows.filter((r) => r.year === y).length]).filter((x) => x[1]);
      const yearNote = h('p', { class: 'note' + (blank ? ' warn' : ''), text: blank
        ? `The PDF does not clearly say which grade ${blank === 1 ? 'one class was' : blank + ' classes were'} taken in. Choose it in the \u201cTaken in\u201d column, or fill the blanks together:`
        : 'Taken in: ' + counts.map(([y, n]) => `grade ${y} (${n})`).join(', ') + '. Change any that are wrong.' });
      const fillBlanks = blank ? h('div', { class: 'row' }, YEARS.map((y) => h('button', { type: 'button', class: 'btn small', text: 'Blanks to grade ' + y, onclick: () => { for (const r of reportState.rows) if (!r.year) r.year = y; renderPanel(); } }))) : null;
      const updateBtn = () => { const n = reportState.rows.filter((r) => r.keep).length; btn.textContent = `Import ${n} class${n === 1 ? '' : 'es'}`; btn.disabled = !n; };
      updateBtn();
      btn.addEventListener('click', () => {
        let added = 0, updated = 0;
        for (const r of reportState.rows.filter((x) => x.keep && x.name.trim())) {
          if (profile.courses.length >= 120) break;
          const dup = matchExisting(r);
          if (dup) { dup.grade = r.grade; dup.level = r.level; dup.year = r.year || dup.year; updated++; continue; }
          profile.courses.push({ id: uid(), name: r.name.trim(), level: r.level, grade: r.grade, year: r.year, credits: '1', exam: '' }); added++;
        }
        save(); reportState.rows = []; reportState.status = `Imported ${added} new class${added === 1 ? '' : 'es'}${updated ? ` and updated ${updated}` : ''}.`;
        refreshSummary(); toast('Classes imported. Review them on the Grades tab.'); showTab('grades');
      });
      review.push(card('Review before importing',
        h('p', { class: 'note', text: 'The last grade in each row (usually the final or latest term) is used. Change it if your report card shows something different.' }),
        yearNote, fillBlanks,
        h('div', { class: 'tablewrap' }, h('table', { class: 'grid' }, h('thead', {}, h('tr', {}, ['', 'Class', 'Level', 'Grade', 'Taken in'].map((t) => h('th', { text: t })))), body)),
        h('div', { class: 'row' }, btn, h('button', { type: 'button', class: 'btn', onclick: () => { reportState.rows = []; reportState.status = ''; renderPanel(); }, text: 'Discard' }))));
    }

    return h('div', { class: 'stack' },
      h('h2', { text: 'Report card (PDF)' }),
      note('Upload a report card or transcript PDF and the classes and grades are pulled out for you to review. It works with PDFs that contain real text (most school portals). Scanned photos of paper cannot be read.'),
      card(null, picker,
        reportState.status ? h('p', { class: 'status', role: 'status', text: reportState.status }) : null,
        ...reportState.warnings.map((w) => h('p', { class: 'warn', text: w }))),
      ...review,
      reportState.lines.length ? h('details', { class: 'card' }, h('summary', { text: 'Show the text that was read from the PDF' }), h('pre', { class: 'raw', text: reportState.lines.join('\n') })) : null);
  };

  /* ---------- tab: AP classes ---------- */

  const OTHER_AP = '__other__';
  RENDERERS.ap = () => {
    const draft = { course: '', other: '', year: profile.ui.year || '', grade: '', exam: '' };
    const apList = profile.courses.filter((c) => c.level === 'AP');
    const otherInput = h('input', { type: 'text', placeholder: 'Name of the AP course', maxlength: 70, 'aria-label': 'Other AP course name' });
    const otherField = field('Course name', otherInput, '', 'hidden');
    const sel = h('select', { id: 'ap-select', 'aria-label': 'AP class' },
      h('option', { value: '', text: 'Choose an AP class\u2026' }),
      APCourses.GROUPS.map(([group, list]) => h('optgroup', { label: group }, list.map(([name]) => h('option', { value: name, text: name })))),
      h('option', { value: OTHER_AP, text: 'Other AP course\u2026' }));
    sel.addEventListener('change', () => { draft.course = sel.value; otherField.classList.toggle('hidden', sel.value !== OTHER_AP); });
    const yearSel = select(yearOptions('Year taken'), draft.year, (v) => { draft.year = v; }, 'Year taken');
    const gradeIn = h('input', { type: 'text', placeholder: 'Class grade', maxlength: 6, 'aria-label': 'Class grade' });
    const examSel = select([['', 'Exam score'], ['5', '5'], ['4', '4'], ['3', '3'], ['2', '2'], ['1', '1']], '', (v) => { draft.exam = v; }, 'AP exam score');
    const addBtn = h('button', { type: 'button', class: 'btn primary', text: 'Add AP class', onclick: () => {
      const name = draft.course === OTHER_AP ? otherInput.value.trim() : draft.course;
      if (!name) { toast('Choose an AP class first.'); sel.focus(); return; }
      if (profile.courses.some((c) => c.level === 'AP' && c.name === name && c.year === draft.year)) { toast('That AP class is already on your list.'); return; }
      profile.ui.year = draft.year;
      profile.courses.push({ id: uid(), name, level: 'AP', grade: gradeIn.value.trim(), year: draft.year, credits: '1', exam: draft.exam });
      save(); renderPanel(); toast(name + ' added.');
    } });

    const body = h('tbody');
    apList.sort((a, b) => (a.year || '9').localeCompare(b.year || '9', undefined, { numeric: true })).forEach((c) => {
      body.append(h('tr', { class: 'rowin' },
        h('td', { class: 'strong', text: c.name || 'Untitled AP' }),
        h('td', {}, select(yearOptions('\u2014'), c.year, (v) => { c.year = v; save(); }, 'Year')),
        h('td', {}, input(c, 'grade', { maxlength: 6, placeholder: 'in progress', 'aria-label': 'Class grade for ' + c.name })),
        h('td', {}, select([['', '\u2014'], ['5', '5'], ['4', '4'], ['3', '3'], ['2', '2'], ['1', '1']], c.exam, (v) => { c.exam = v; save(); refreshSummary(); }, 'Exam score for ' + c.name)),
        h('td', {}, h('button', { type: 'button', class: 'icon', 'aria-label': 'Remove ' + c.name, onclick: () => { profile.courses = profile.courses.filter((x) => x !== c); save(); renderPanel(); }, text: '\u00d7' }))));
    });
    const r = Model.rigorSummary(profile.courses);
    return h('div', { class: 'stack' },
      h('h2', { text: 'AP classes' }),
      note('Pick every AP class you have taken or are taking from the dropdown. They also appear on the Grades tab, so you only enter them once.'),
      h('div', { class: 'statrow' }, chip('AP classes', String(r.ap), 'on your list', 5), chip('Exams scored', String(r.examCount), r.examAvg != null ? 'average ' + r.examAvg : 'add scores as they arrive', 4)),
      card('Add an AP class',
        h('div', { class: 'apform' }, field('AP class', sel), otherField, field('Year', yearSel), field('Class grade', gradeIn, 'optional'), field('AP exam', examSel, 'optional')),
        h('div', { class: 'row' }, addBtn)),
      card('Your AP classes', apList.length ? h('div', { class: 'tablewrap' }, h('table', { class: 'grid' }, h('thead', {}, h('tr', {}, ['Class', 'Year', 'Class grade', 'Exam', ''].map((t) => h('th', { text: t })))), body)) : note('No AP classes yet.')));
  };

  /* ---------- tab: Activities ---------- */

  let editingId = null;
  let draftAct = null;
  const blankAct = () => ({ id: uid(), kind: 'extracurricular', name: '', role: 'member', level: 'school', years: [], hours: '', weeks: '' });
  const labelOf = (list, key) => (list.find((x) => x[0] === key) || [key, key])[1];

  RENDERERS.activities = () => {
    if (!draftAct) draftAct = blankAct();
    const d = draftAct;
    const kindOrder = Activities.KINDS.map((k) => k[0]);
    const sum = Activities.summarize(profile.activities);

    const yearBoxes = h('div', { class: 'checks', role: 'group', 'aria-label': 'Grades participated' }, YEARS.map((y) => h('label', { class: 'check' },
      h('input', { type: 'checkbox', checked: d.years.includes(Number(y)), onchange: (e) => { const n = Number(y); d.years = e.target.checked ? [...new Set([...d.years, n])] : d.years.filter((x) => x !== n); } }), ' ' + y + 'th')));

    const form = card(editingId ? 'Edit activity' : 'Add an activity',
      h('div', { class: 'grid2' },
        field('Type', select(Activities.KINDS.map((k) => [k[0], k[1]]), d.kind, (v) => { d.kind = v; }, 'Activity type')),
        field('Name', input(d, 'name', { maxlength: 80, placeholder: 'e.g. Robotics Club, Food bank volunteer', 'aria-label': 'Activity name' }))),
      h('div', { class: 'grid2' },
        field('Your role', select(Activities.ROLES.map((r) => [r[0], r[1]]), d.role, (v) => { d.role = v; }, 'Role')),
        field('Highest level of recognition or reach', select(Activities.LEVELS.map((l) => [l[0], l[1]]), d.level, (v) => { d.level = v; }, 'Level'), 'e.g. state qualifier = State; leading a school club = School')),
      h('div', { class: 'grid3' },
        field('Grades involved', yearBoxes),
        field('Hours per week', input(d, 'hours', { type: 'number', min: 0, max: 80, step: 0.5, placeholder: '4' })),
        field('Weeks per year', input(d, 'weeks', { type: 'number', min: 0, max: 52, placeholder: '30' }))),
      h('div', { class: 'row' },
        h('button', { type: 'button', class: 'btn primary', text: editingId ? 'Save changes' : 'Add activity', onclick: () => {
          if (!d.name.trim()) { toast('Give the activity a name.'); return; }
          if (profile.activities.length >= 60 && !editingId) { toast('That is plenty! Remove one to add another.'); return; }
          const item = Object.assign({}, d, { name: d.name.trim(), years: d.years.slice() });
          if (editingId) profile.activities = profile.activities.map((a) => (a.id === editingId ? item : a)); else profile.activities.push(item);
          editingId = null; draftAct = blankAct(); save(); renderPanel(); toast('Saved.');
        } }),
        editingId ? h('button', { type: 'button', class: 'btn', text: 'Cancel', onclick: () => { editingId = null; draftAct = blankAct(); renderPanel(); } }) : null));

    const lists = [];
    for (const kind of kindOrder) {
      const items = profile.activities.filter((a) => a.kind === kind);
      if (!items.length) continue;
      lists.push(h('div', { class: 'group' }, h('h4', { text: labelOf(Activities.KINDS, kind) }),
        items.map((a) => h('div', { class: 'act rowin' },
          h('div', { class: 'actmain' },
            h('strong', { text: a.name }),
            h('span', { class: 'meta', text: `${labelOf(Activities.ROLES.map((r) => [r[0], r[1]]), a.role)} \u00b7 ${labelOf(Activities.LEVELS.map((l) => [l[0], l[1]]), a.level)} level \u00b7 ${a.years.length ? 'grades ' + a.years.slice().sort().join(', ') : 'grades not set'}${a.hours && a.weeks ? ` \u00b7 ${a.hours} h/wk \u00d7 ${a.weeks} wks` : ''}` })),
          h('span', { class: 'pts', title: 'Activity points (max 15)', text: Activities.score(a).toFixed(1) + ' pts' }),
          h('button', { type: 'button', class: 'btn small', text: 'Edit', onclick: () => { editingId = a.id; draftAct = Object.assign({}, a, { years: a.years.slice() }); renderPanel(); window.scrollTo({ top: 0, behavior: 'smooth' }); } }),
          h('button', { type: 'button', class: 'icon', 'aria-label': 'Remove ' + a.name, text: '\u00d7', onclick: () => { profile.activities = profile.activities.filter((x) => x !== a); if (editingId === a.id) { editingId = null; draftAct = blankAct(); } save(); renderPanel(); } })))));
    }

    return h('div', { class: 'stack' },
      h('h2', { text: 'Extracurriculars, clubs & nonprofits' }),
      note('Add sports, arts, clubs, volunteering, nonprofit work, jobs and family responsibilities. Depth, leadership and recognition count more than how many you list.'),
      h('div', { class: 'statrow' }, chip('Activity index', String(sum.index), sum.tier, 4), chip('Activities', String(sum.count), 'top 10 are scored', 1),
        h('div', { class: 'chip wide' }, h('span', { class: 'clabel', text: 'Strength' }), h('span', { class: 'bar' }, h('span', { class: 'fill', style: { width: sum.index + '%' } })))),
      form,
      lists.length ? card('Your activities', lists) : note('No activities yet.'),
      note('The index is a simple, transparent score (recognition level + leadership + years and hours). It is a rough guide, not how any college scores applicants.'));
  };

  /* ---------- shared: standards display ---------- */

  const STATUS = {
    above: ['\u2713', 'Above', 'above'], meets: ['\u2713', 'Meets', 'meets'], close: ['~', 'Close', 'close'],
    below: ['\u2717', 'Below', 'below'], unknown: ['?', 'Add info', 'unknown'], na: ['\u2013', 'Not used', 'na']
  };
  const OVERALL = { meets: ['\u2713', 'Meets standards'], close: ['~', 'Within reach'], below: ['\u2717', 'Below standards'], unknown: ['?', 'Add info'] };

  const overallBadge = (o) => h('span', { class: 'badge ' + o }, h('span', { class: 'sym', 'aria-hidden': 'true', text: OVERALL[o][0] }), ' ' + OVERALL[o][1]);
  const satRangeText = (c) => (c.blind ? 'Test-blind' : c.sat25 && c.sat75 ? c.sat25 + '\u2013' + c.sat75 : 'n/a');

  function satBar(college, student) {
    if (college.blind) return note('This college does not consider SAT or ACT scores.');
    if (!(college.sat25 && college.sat75)) return note('No SAT range on file for this college.');
    const lo = 400, hi = 1600, at = (v) => Math.min(100, Math.max(0, ((v - lo) / (hi - lo)) * 100));
    const v = student.sat.value;
    return h('div', { class: 'satbar', role: 'img', 'aria-label': `Middle 50% SAT ${college.sat25} to ${college.sat75}${v != null ? '; your score ' + v : ''}` },
      h('div', { class: 'track' },
        h('div', { class: 'range', style: { left: at(college.sat25) + '%', width: at(college.sat75) - at(college.sat25) + '%' } }),
        v != null ? h('div', { class: 'me', style: { left: at(v) + '%' } }, h('span', { text: String(v) })) : null),
      h('div', { class: 'ticks' }, h('span', { text: '400' }), h('span', { class: 'rl', style: { left: at(college.sat25) + '%' }, text: String(college.sat25) }), h('span', { class: 'rr', style: { left: at(college.sat75) + '%' }, text: String(college.sat75) }), h('span', { text: college.sat75 > 1440 ? '' : '1600' })));
  }

  /* ---------- tab: Preferred colleges ---------- */

  let focusId = null;

  RENDERERS.colleges = () => {
    const student = Model.buildStudent(profile);
    const chosen = profile.colleges.map(collegeById).filter(Boolean);
    if (!chosen.find((c) => c.id === focusId)) focusId = chosen.length ? chosen[0].id : null;

    const available = allColleges().filter((c) => !profile.colleges.includes(c.id));
    const dl = h('datalist', { id: 'college-list' }, available.map((c) => h('option', { value: c.name })));
    const picker = h('input', { type: 'text', id: 'college-input', list: 'college-list', placeholder: 'Start typing a college name\u2026', 'aria-label': 'Add a college', autocomplete: 'off' });
    // Several mobile browsers ignore datalist, so outside the extension the suggestions are drawn by the app.
    const ownList = Platform.kind !== 'extension';
    const suggest = h('div', { class: 'suggest', role: 'group', 'aria-label': 'Matching colleges' });
    if (ownList) {
      picker.removeAttribute('list');
      picker.addEventListener('input', () => {
        const q = picker.value.trim().toLowerCase();
        suggest.textContent = '';
        if (!q) return;
        for (const c of available.filter((x) => x.name.toLowerCase().includes(q)).slice(0, 6)) suggest.append(h('button', { type: 'button', text: c.name, onclick: () => addCollege(c) }));
      });
    }
    const addCollege = (c) => { profile.colleges.push(c.id); focusId = c.id; save(); renderPanel(); toast(c.name + ' added.'); };
    const addPicked = () => {
      const q = picker.value.trim().toLowerCase();
      const hit = available.find((c) => c.name.toLowerCase() === q) || available.filter((c) => c.name.toLowerCase().includes(q))[0];
      if (!q || !hit) { toast(q ? 'No college matched. Check the spelling or add it below.' : 'Type a college name first.'); return; }
      addCollege(hit);
    };
    picker.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addPicked(); } });

    const custom = { name: '', state: '', control: 'Private', accept: '', sat25: '', sat75: '', gpa: '', blind: false };
    const customForm = h('details', { class: 'card' }, h('summary', { text: 'Add a college that isn\u2019t in the list' }),
      note('Look up the numbers in the college\u2019s Common Data Set (Section C) or on its admissions page.'),
      h('div', { class: 'grid2' }, field('College name', input(custom, 'name', { maxlength: 80 })), field('State', select([['', '\u2014']].concat(US_STATES.map((s) => [s, s])), '', (v) => { custom.state = v; }, 'State'))),
      h('div', { class: 'grid3' },
        field('Public or private', select([['Private', 'Private'], ['Public', 'Public']], 'Private', (v) => { custom.control = v; }, 'Control')),
        field('Acceptance rate (%)', input(custom, 'accept', { type: 'number', min: 1, max: 99, step: 0.1, placeholder: '25' })),
        field('Typical admitted GPA (unweighted)', input(custom, 'gpa', { type: 'number', min: 2, max: 4, step: 0.01, placeholder: '3.7' }))),
      h('div', { class: 'grid3' },
        field('SAT 25th percentile', input(custom, 'sat25', { type: 'number', min: 400, max: 1600, step: 10 })),
        field('SAT 75th percentile', input(custom, 'sat75', { type: 'number', min: 400, max: 1600, step: 10 })),
        field('Ignores test scores', h('input', { type: 'checkbox', 'aria-label': 'Ignores test scores', onchange: (e) => { custom.blind = e.target.checked; } }))),
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn primary', text: 'Add college', onclick: () => {
        const accept = parseFloat(custom.accept) / 100, gpa = parseFloat(custom.gpa);
        if (!custom.name.trim() || !(accept > 0 && accept < 1) || !(gpa >= 2 && gpa <= 4)) { toast('Name, acceptance rate (1\u201399%) and GPA (2.0\u20134.0) are required.'); return; }
        const s25 = parseInt(custom.sat25, 10), s75 = parseInt(custom.sat75, 10);
        if (!custom.blind && !(s25 > 0 && s75 >= s25)) { toast('Enter the SAT 25th and 75th percentiles, or tick \u201cIgnores test scores\u201d.'); return; }
        const c = { id: 'c' + uid(), name: custom.name.trim(), state: custom.state, control: custom.control, accept, sat25: custom.blind ? null : s25, sat75: custom.blind ? null : s75, gpa, blind: custom.blind, custom: true };
        profile.customColleges.push(c); profile.colleges.push(c.id); focusId = c.id; save(); renderPanel(); toast(c.name + ' added.');
      } })));

    const list = h('div', { class: 'collist' });
    chosen.forEach((c) => {
      const std = Model.standards(student, c);
      const ch = Model.chance(student, c);
      list.append(h('div', { class: 'colrow rowin' + (c.id === focusId ? ' active' : '') },
        h('button', { type: 'button', class: 'colmain', 'aria-pressed': String(c.id === focusId), onclick: () => { focusId = c.id; renderPanel(); if (window.matchMedia('(max-width: 920px)').matches) document.querySelector('.detail').scrollIntoView({ behavior: REDUCE ? 'auto' : 'smooth', block: 'start' }); } },
          h('strong', { text: c.name }),
          h('span', { class: 'meta', text: `${c.state ? c.state + ' \u00b7 ' : ''}${c.control} \u00b7 ${(c.accept * 100).toFixed(c.accept < 0.1 ? 1 : 0)}% admitted \u00b7 SAT ${satRangeText(c)}` }),
          h('span', { class: 'badges' }, overallBadge(std.overall), ch ? h('span', { class: 'badge cat-' + ch.category, text: ch.categoryLabel + ' \u00b7 ' + pct(ch.p) }) : null)),
        h('button', { type: 'button', class: 'icon', 'aria-label': 'Remove ' + c.name, text: '\u00d7', onclick: () => { profile.colleges = profile.colleges.filter((x) => x !== c.id); save(); renderPanel(); } })));
    });

    const focus = chosen.find((c) => c.id === focusId);
    const detail = h('div', { class: 'detail card' });
    if (!focus) {
      detail.append(h('h3', { text: 'Do you meet the standards?' }), note('Add a college and this panel will compare your SAT, GPA, course rigor and activities with its typical admitted student.'));
    } else {
      const std = Model.standards(student, focus);
      const ch = Model.chance(student, focus);
      detail.append(
        h('h3', { text: focus.name }),
        h('p', { class: 'meta', text: `${focus.state ? focus.state + ' \u00b7 ' : ''}${focus.control} \u00b7 ${(focus.accept * 100).toFixed(focus.accept < 0.1 ? 1 : 0)}% acceptance rate` }),
        h('div', { class: 'verdict ' + std.overall }, h('span', { class: 'bigsym', 'aria-hidden': 'true', text: OVERALL[std.overall][0] }), h('div', {}, h('strong', { text: OVERALL[std.overall][1] }), h('p', { text: std.summary }))),
        h('h4', { text: 'SAT: middle 50% of students' }), satBar(focus, student),
        h('h4', { text: 'Standards check' }),
        h('ul', { class: 'checks2' }, std.items.map((i) => h('li', { class: 'st-' + i.status },
          h('span', { class: 'sym', 'aria-hidden': 'true', text: STATUS[i.status][0] }),
          h('span', { class: 'cl' }, h('span', { class: 'ltop' }, h('strong', { text: i.label }), h('span', { class: 'sw', text: ' \u2014 ' + STATUS[i.status][1] })), h('span', { class: 'det', text: i.detail }))))),
        ch ? h('div', { class: 'chance' },
          h('h4', { text: 'Estimated chance' }),
          h('div', { class: 'chancebar' }, h('span', { class: 'fill cat-' + ch.category, style: { width: Math.round(ch.p * 100) + '%' } })),
          h('p', {}, h('strong', { text: pct(ch.p) }), ` \u2014 ${ch.categoryLabel}. `, ch.stateNote ? `(${ch.stateNote}) ` : '', `Confidence: ${ch.confidence}${ch.confidence === 'low' ? ' (add more info)' : ''}.`),
          student.sat.source === 'psat' ? h('p', { class: 'hint', text: 'Uses a rough SAT projection from your PSAT.' }) : null,
          h('p', { class: 'hint', text: 'A rough estimate from public averages, not a prediction. It cannot see essays, recommendations, interviews or financial aid.' })) : note('Add a GPA, an SAT/PSAT score or your classes to see an estimate.'),
        h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn', text: 'See scholarships', onclick: () => showTab('scholarships') })),
        focus.custom ? h('button', { type: 'button', class: 'btn small', text: 'Delete this custom college', onclick: () => { profile.customColleges = profile.customColleges.filter((x) => x.id !== focus.id); profile.colleges = profile.colleges.filter((x) => x !== focus.id); save(); renderPanel(); } }) : '',
        h('p', { class: 'hint', text: 'College figures are approximate and change every year. Check the college\u2019s own Common Data Set before relying on a number.' }));
    }

    return h('div', { class: 'stack' },
      h('h2', { text: 'Preferred colleges' }),
      note('Choose the colleges you like. Next to each one you can see whether your info meets its standards.'),
      h('div', { class: 'split' },
        h('div', { class: 'left' },
          card('Add a college', h('div', { class: 'addrow' }, picker, ownList ? null : dl, h('button', { type: 'button', class: 'btn primary', text: 'Add', onclick: addPicked })), suggest),
          chosen.length ? list : note('No colleges chosen yet.'),
          customForm),
        detail));
  };

  /* ---------- tab: My matches ---------- */

  const matchFilter = { control: '', state: '', q: '', onlyMeets: false };

  RENDERERS.matches = () => {
    const student = Model.buildStudent(profile);
    const results = h('div', { class: 'results' });
    const ranked = Model.rank(student, allColleges());

    const renderResults = () => {
      results.textContent = '';
      const q = matchFilter.q.trim().toLowerCase();
      const rows = ranked.filter((r) => (!matchFilter.control || r.college.control === matchFilter.control) && (!matchFilter.state || r.college.state === matchFilter.state)
        && (!q || r.college.name.toLowerCase().includes(q)) && (!matchFilter.onlyMeets || r.standards.overall === 'meets'));
      if (!rows.length) { results.append(note('No colleges match these filters.')); return; }
      let delay = 0;
      for (const cat of Model.CATEGORIES) {
        const inCat = rows.filter((r) => r.chance.category === cat.key);
        if (!inCat.length) continue;
        results.append(h('div', { class: 'catgroup' },
          h('h3', { class: 'cat-' + cat.key }, h('span', { class: 'cdot', 'aria-hidden': 'true' }), ` ${cat.label} `, h('span', { class: 'count', text: '(' + inCat.length + ')' })),
          inCat.map((r) => {
            const c = r.college, on = profile.colleges.includes(c.id);
            return h('div', { class: 'match rowin', style: { '--d': Math.min(delay++, 14) } },
              h('div', { class: 'mmain' }, h('strong', { text: c.name }), h('span', { class: 'meta', text: `${c.state ? c.state + ' \u00b7 ' : ''}${c.control} \u00b7 ${(c.accept * 100).toFixed(c.accept < 0.1 ? 1 : 0)}% admitted \u00b7 SAT ${satRangeText(c)}` })),
              h('div', { class: 'mchance' }, h('span', { class: 'chancebar' }, h('span', { class: 'fill cat-' + cat.key, style: { width: Math.round(r.chance.p * 100) + '%' } })), h('strong', { text: pct(r.chance.p) })),
              overallBadge(r.standards.overall),
              h('button', { type: 'button', class: 'btn small' + (on ? ' on' : ''), 'aria-pressed': String(on), text: on ? 'In my list' : 'Add to my list', onclick: () => {
                if (on) profile.colleges = profile.colleges.filter((x) => x !== c.id); else profile.colleges.push(c.id);
                save(); renderResults(); refreshSummary();
              } }));
          })));
      }
    };

    if (student.gpaUW == null && student.sat.value == null && !student.hasCourses) {
      return h('div', { class: 'stack' }, h('h2', { text: 'My matches' }), card('Add a little more first', note('Enter your GPA (or grades) and an SAT or PSAT score and this page will rank colleges by your estimated chance.'),
        h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn primary', text: 'Go to Profile & GPA', onclick: () => showTab('profile') }), h('button', { type: 'button', class: 'btn', text: 'Go to SAT', onclick: () => showTab('sat') }))));
    }

    const counts = Object.fromEntries(Model.CATEGORIES.map((c) => [c.key, ranked.filter((r) => r.chance.category === c.key).length]));
    const states = [...new Set(allColleges().map((c) => c.state).filter(Boolean))].sort();
    const q = h('input', { type: 'search', placeholder: 'Search colleges', 'aria-label': 'Search colleges', value: matchFilter.q });
    q.addEventListener('input', () => { matchFilter.q = q.value; renderResults(); });
    renderResults();
    return h('div', { class: 'stack' },
      h('h2', { text: 'My matches' }),
      note('Every college in the list, ranked by your estimated chance. Likely \u2265 75%, Target 40\u201375%, Reach 15\u201340%, Long shot under 15%. Selective schools are capped because nobody is a sure thing.'),
      h('div', { class: 'statrow' }, Model.CATEGORIES.map((c, i) => h('div', { class: 'chip cat-' + c.key }, h('span', { class: 'clabel', text: c.label }), h('span', { class: 'cvalue', text: String(counts[c.key]) }), h('span', { class: 'csub', text: 'colleges' })))),
      student.sat.value == null || student.gpaUW == null || !student.hasCourses || !student.hasActivities
        ? card(null, note('Estimates get better as you add more: ' + [student.gpaUW == null ? 'GPA' : null, student.sat.value == null ? 'SAT or PSAT' : null, !student.hasCourses ? 'classes' : null, !student.hasActivities ? 'activities' : null].filter(Boolean).join(', ') + '.', 'warn')) : null,
      h('div', { class: 'filters card' },
        field('Search', q),
        field('Type', select([['', 'All'], ['Public', 'Public'], ['Private', 'Private']], matchFilter.control, (v) => { matchFilter.control = v; renderResults(); }, 'Type')),
        field('State', select([['', 'All states']].concat(states.map((s) => [s, s])), matchFilter.state, (v) => { matchFilter.state = v; renderResults(); }, 'State')),
        h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: matchFilter.onlyMeets, onchange: (e) => { matchFilter.onlyMeets = e.target.checked; renderResults(); } }), ' Only where I meet standards')),
      results);
  };

  /* ---------- tab: Scholarships ---------- */

  const AID = {
    merit: ['meets', 'Merit scholarships', ''],
    few: ['close', 'Mostly need-based', 'Merit scholarships are rare here. Most aid depends on your family\u2019s finances.'],
    need: ['close', 'Need-based only', 'This college does not give merit scholarships. Its aid depends on your family\u2019s finances and can be generous, so apply for financial aid.'],
    unchecked: ['unknown', 'Not checked yet', 'We have not confirmed what this college offers. Its own site is the best place to look.']
  };
  const outLink = (url, text, primary) => h('a', { class: 'btn' + (primary ? ' primary' : ''), href: url, target: '_blank', rel: 'noopener noreferrer', text: text + ' \u2197' });

  function stateAid(home, chosen, student) {
    const st = Scholarships.STATE[home];
    if (!st || !chosen.some((c) => c.state === home)) return null;
    const sat = student.sat.source === 'sat' ? student.sat.value : null;
    return card(st.name,
      h('p', { class: 'note', text: `${st.text} For ${home} residents who go to college in ${home}.` }),
      st.tiers.length ? h('ul', { class: 'awards' }, st.tiers.map(([name, cut, rest]) => {
        const years = Object.keys(cut);
        const passes = sat == null ? '' : sat >= Math.max(...Object.values(cut)) ? 'Your SAT is high enough' : sat < Math.min(...Object.values(cut)) ? `Your SAT is ${Math.min(...Object.values(cut)) - sat} points short` : 'Depends on your graduation year';
        return h('li', {}, h('strong', { text: name }), h('span', { class: 'det', text: `SAT ${years.map((y) => `${cut[y]} (class of ${y})`).join(' or ')}, ${rest}.` }), passes ? h('span', { class: 'tagline', text: passes + ' (' + sat + ').' }) : null);
      })) : null,
      st.note ? note(st.note) : null,
      h('div', { class: 'row' }, outLink(Scholarships.search(st.search), 'Find the official rules')));
  }

  RENDERERS.scholarships = () => {
    const student = Model.buildStudent(profile);
    const home = profile.student.state;
    const chosen = profile.colleges.map(collegeById).filter(Boolean);
    const title = h('h2', { text: 'Scholarships' });
    if (!chosen.length) {
      return h('div', { class: 'stack' }, title, card('Add colleges first', note('This page shows scholarships for the colleges on your Preferred colleges list.'),
        h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn primary', onclick: () => showTab('colleges'), text: 'Choose colleges' }))));
    }
    const cards = chosen.map((c) => {
      const d = Scholarships.get(c), link = Scholarships.link(c), [cls, label, text] = AID[d.type];
      return h('div', { class: 'card school' },
        h('div', { class: 'schoolhead' }, h('h3', { text: c.name }), h('span', { class: 'badge ' + cls, text: label })),
        text ? note(text) : null,
        d.awards.length ? h('ul', { class: 'awards' }, d.awards.map(([name, what, who]) => {
          const fit = Scholarships.applies(who, home, c.state);
          const whoText = who === 'in' ? `${c.state} residents only` : who === 'out' ? `Students from outside ${c.state}` : '';
          return h('li', { class: fit === 'no' ? 'notforyou' : '' }, h('strong', { text: name }), h('span', { class: 'det', text: what }),
            whoText ? h('span', { class: 'tagline', text: whoText + (fit === 'no' ? ' \u2014 not open to you' : fit === 'yes' ? ' \u2014 matches your home state' : '') }) : null);
        })) : null,
        d.note ? note(d.note) : null,
        h('div', { class: 'row' }, outLink(link.url, link.label, true), outLink(Scholarships.search(c.name + ' net price calculator'), 'Net price calculator')));
    });
    return h('div', { class: 'stack' }, title,
      note(`Scholarships at the ${chosen.length === 1 ? 'college' : chosen.length + ' colleges'} on your Preferred colleges list. The biggest awards often close between October and December of senior year.`),
      h('p', { class: 'note warn', text: `Compiled in ${Scholarships.CHECKED}. Awards, amounts and deadlines change every year, so confirm on the college\u2019s own site before you count on one.` }),
      home ? null : card(null, note('Some awards depend on where you live. Choose your home state on the Profile tab to see which ones are open to you.'), h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn', onclick: () => showTab('profile'), text: 'Set my home state' }))),
      stateAid(home, chosen, student),
      cards,
      card('For every college',
        h('ul', { class: 'plain' },
          h('li', { text: 'Fill out the FAFSA as soon as it opens in the fall. Many colleges need it even for some scholarships.' }),
          h('li', { text: 'Ask each department you might major in. Many have their own awards.' }),
          h('li', { text: 'Never pay to apply for a scholarship, and never give a bank password to get one.' })),
        h('div', { class: 'row' }, outLink('https://studentaid.gov/h/apply-for-aid/fafsa', 'FAFSA (official)'), home && !Scholarships.STATE[home] ? outLink(Scholarships.search(home + ' state merit scholarship program official'), `Search ${home} state scholarships`) : null)));
  };

  /* ---------- header actions ---------- */

  function applyTheme() {
    const pref = profile.ui.theme;
    const dark = pref === 'dark' || (pref === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    Platform.setDark(dark);
    const b = document.getElementById('btn-theme');
    b.textContent = 'Theme: ' + pref.charAt(0).toUpperCase() + pref.slice(1);
  }

  const $menu = document.getElementById('btn-menu');
  const $actions = document.getElementById('actions');
  function setMenu(open) { $menu.setAttribute('aria-expanded', String(open)); $actions.classList.toggle('open', open); }

  /** Android back button: close the menu, then go to the previous section, then leave the app. */
  function goBack() {
    if ($actions.classList.contains('open')) { setMenu(false); return true; }
    const prev = backStack.pop();
    if (!prev) return false;
    showTab(prev, false, true);
    return true;
  }

  function wireHeader() {
    document.getElementById('btn-theme').addEventListener('click', () => {
      const order = ['auto', 'light', 'dark'];
      profile.ui.theme = order[(order.indexOf(profile.ui.theme) + 1) % order.length]; save(); applyTheme();
    });
    document.getElementById('btn-export').addEventListener('click', async () => {
      const msg = await Platform.saveFile('collegibility-profile.json', JSON.stringify(profile, null, 2));
      if (msg) toast(msg);
    });
    document.getElementById('private-note').textContent = `Stays on ${Platform.place}. No account, no uploads.`;
    $menu.addEventListener('click', () => setMenu($menu.getAttribute('aria-expanded') !== 'true'));
    document.addEventListener('click', (e) => { if (!e.target.closest('#actions, #btn-menu')) setMenu(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });
    const imp = document.getElementById('import-file');
    if (Platform.kind === 'native') imp.removeAttribute('accept'); // Android greys out exported .json files otherwise
    imp.addEventListener('change', async () => {
      const f = imp.files[0]; imp.value = '';
      if (!f) return;
      try {
        if (f.size > 2 * 1024 * 1024) throw new Error('too large');
        const data = JSON.parse(await f.text());
        if (!data || typeof data !== 'object' || data.v !== 1) throw new Error('not a profile');
        profile = normalize(data); save(); applyTheme(); buildNav(); currentTab = null; showTab(profile.ui.tab, true); toast('Profile imported.');
      } catch (e) { toast('That file is not a Collegibility profile.'); }
    });
    document.getElementById('btn-import').addEventListener('click', () => imp.click());
    let confirm = false, timer = null;
    const reset = document.getElementById('btn-reset');
    reset.addEventListener('click', async () => {
      if (!confirm) { confirm = true; reset.textContent = 'Press again to erase'; reset.classList.add('danger'); timer = setTimeout(() => { confirm = false; reset.textContent = 'Erase data'; reset.classList.remove('danger'); }, 4000); return; }
      clearTimeout(timer); confirm = false; reset.textContent = 'Erase data'; reset.classList.remove('danger'); setMenu(false);
      clearTimeout(saveTimer); saveTimer = null; backStack.length = 0;
      await store.clear(); profile = defaultProfile(); reportState.rows = []; reportState.lines = []; reportState.status = ''; clearSatImport(); draftAct = null; editingId = null; focusId = null;
      applyTheme(); currentTab = null; showTab('profile', true); toast('All data erased.');
    });
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
  }

  /* ---------- start ---------- */

  async function init() {
    profile = normalize(await store.get());
    Platform.start(goBack);
    applyTheme(); buildNav(); wireHeader();
    showTab(profile.ui.tab, true);
    document.body.classList.add('ready');
    Platform.ready();
  }
  init();
})();
