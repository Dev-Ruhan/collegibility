/*
 * model.js — transparent admissions estimator. Pure functions, no network, no hidden data.
 *
 * How the estimate works (all constants are visible below):
 *   1. Compare the student with each college's typical admitted student: SAT vs the middle-50% range,
 *      unweighted GPA vs the typical admitted GPA, course rigor vs what that selectivity band usually shows.
 *   2. Combine those into one standardised score z (0 = like the typical admitted student).
 *   3. Start from the college's overall acceptance rate and shift the odds by z:
 *        logit(p) = logit(acceptRate) + 1.15 * (z + 0.9)
 *      (+0.9 because the applicant pool is on average weaker than the admitted class).
 *   4. Nudge for in-state at public universities, then cap: no one is a lock at selective schools
 *        cap = min(0.95, 0.15 + 4 * acceptRate).
 * It is a rough guide built from public averages. It cannot see essays, recommendations, interviews,
 * hooks, financial aid, major, demonstrated interest or school-specific rules (e.g. UT Austin's top-10% rule).
 */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./gpa.js'), require('./activities.js'));
  else root.Model = factory(root.GPA, root.Activities);
})(typeof self !== 'undefined' ? self : this, function (GPA, Activities) {
  'use strict';

  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
  const logit = (p) => Math.log(p / (1 - p));
  const sigmoid = (x) => 1 / (1 + Math.exp(-x));
  const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : null; };
  const round10 = (n) => Math.round(n / 10) * 10;

  /* ---------- tests ---------- */

  const validSection = (v) => Number.isInteger(v) && v >= 200 && v <= 800;

  /** attempts: [{ebrw, math, total}] -> best single sitting, superscore, and the value used. */
  function satSummary(attempts) {
    const sittings = [];
    let bestE = 0, bestM = 0, haveSections = false;
    for (const a of attempts || []) {
      const e = num(a.ebrw), m = num(a.math), t = num(a.total);
      let total = null;
      if (validSection(e) && validSection(m)) { total = e + m; haveSections = true; bestE = Math.max(bestE, e); bestM = Math.max(bestM, m); }
      else if (t != null && t >= 400 && t <= 1600) total = t;
      if (total != null) sittings.push(total);
    }
    if (!sittings.length) return { single: null, superscore: null, value: null, count: 0 };
    const single = Math.max(...sittings);
    const superscore = haveSections && sittings.length > 1 ? bestE + bestM : null;
    return { single, superscore, value: superscore != null ? Math.max(single, superscore) : single, count: sittings.length };
  }

  const PSAT_OFFSET = { nmsqt: 50, '10': 50, '89': 120 };
  const PSAT_RANGE = { nmsqt: [320, 1520], '10': [320, 1520], '89': [240, 1440] };

  /** Rough SAT projection from a PSAT total (conservative offset). Used only when there is no SAT. */
  function psatProjection(psat) {
    if (!psat) return null;
    const type = psat.type || 'nmsqt';
    const e = num(psat.ebrw), m = num(psat.math), t = num(psat.total);
    const total = e != null && m != null ? e + m : t;
    const range = PSAT_RANGE[type] || PSAT_RANGE.nmsqt;
    if (total == null || total < range[0] || total > range[1]) return null;
    return { total, projected: Math.min(1600, round10(total + (PSAT_OFFSET[type] || 50))) };
  }

  /** The SAT value used for comparisons: real SAT first, otherwise the PSAT projection (flagged). */
  function studentSat(profile) {
    const s = satSummary(profile.sat);
    if (s.value != null) return { value: s.value, source: 'sat', detail: s };
    const p = psatProjection(profile.psat);
    if (p) return { value: p.projected, source: 'psat', detail: p };
    return { value: null, source: null, detail: null };
  }

  /* ---------- rigor ---------- */

  const LEVEL_RIGOR = { Honors: 0.4, AP: 1.0, IB: 1.0, 'Dual enrollment': 0.75 };

  function rigorSummary(courses) {
    let index = 0, ap = 0, honors = 0, ib = 0, dual = 0, examBonus = 0, examSum = 0, examN = 0;
    for (const c of courses || []) {
      index += LEVEL_RIGOR[c.level] || 0;
      if (c.level === 'AP') ap++;
      if (c.level === 'Honors') honors++;
      if (c.level === 'IB') ib++;
      if (c.level === 'Dual enrollment') dual++;
      const ex = num(c.exam);
      if (c.level === 'AP' && ex != null && ex >= 1 && ex <= 5) {
        examSum += ex; examN++;
        examBonus += ex >= 5 ? 0.4 : ex === 4 ? 0.25 : ex === 3 ? 0.1 : 0;
      }
    }
    index += Math.min(2, examBonus);
    return { index: Math.round(index * 100) / 100, ap, honors, ib, dual, examAvg: examN ? Math.round((examSum / examN) * 10) / 10 : null, examCount: examN, total: (courses || []).length };
  }

  const expectedRigor = (a) => (a < 0.10 ? 8 : a < 0.20 ? 7 : a < 0.35 ? 5 : a < 0.55 ? 3 : 1.5);
  const ecTarget = (a) => (a < 0.10 ? 70 : a < 0.25 ? 55 : a < 0.50 ? 40 : 25);

  /* ---------- student snapshot ---------- */

  function buildStudent(profile) {
    const st = profile.student || {};
    const calc = GPA.compute(profile.courses || []);
    const uwIn = num(st.gpaUW), wIn = num(st.gpaW);
    const gpaUW = uwIn != null && uwIn > 0 && uwIn <= 4.5 ? uwIn : calc.uw;
    const gpaW = wIn != null && wIn > 0 && wIn <= 6.5 ? wIn : calc.w;
    const rigor = rigorSummary(profile.courses);
    const ec = Activities.summarize(profile.activities);
    return {
      state: st.state || '',
      gpaUW, gpaW, gpaFromGrades: calc,
      sat: studentSat(profile),
      rigor,
      hasCourses: rigor.total > 0,
      ec,
      hasActivities: ec.count > 0
    };
  }

  /* ---------- standards ("do I meet them?") ---------- */

  const STATUS_RANK = { above: 3, meets: 2, close: 1, below: 0 };

  function standards(student, college) {
    const a = college.accept;
    const items = [];

    // SAT
    if (college.blind) {
      items.push({ key: 'sat', label: 'SAT', status: 'na', detail: 'Does not consider SAT/ACT scores.' });
    } else if (!(college.sat25 && college.sat75)) {
      items.push({ key: 'sat', label: 'SAT', status: 'unknown', detail: 'No SAT range on file for this college.' });
    } else if (student.sat.value == null) {
      items.push({ key: 'sat', label: 'SAT', status: 'unknown', detail: `Typical range ${college.sat25}\u2013${college.sat75}. Add an SAT or PSAT score.` });
    } else {
      const v = student.sat.value;
      const proj = student.sat.source === 'psat' ? ' (projected from PSAT)' : '';
      let status = 'below';
      if (v >= college.sat75) status = 'above';
      else if (v >= college.sat25) status = 'meets';
      else if (v >= college.sat25 - 60) status = 'close';
      const word = { above: 'Above the middle 50%', meets: 'Within the middle 50%', close: 'Slightly below the middle 50%', below: 'Below the middle 50%' }[status];
      items.push({ key: 'sat', label: 'SAT', status, detail: `${v}${proj}: ${word} (${college.sat25}\u2013${college.sat75}).` });
    }

    // GPA (unweighted)
    if (student.gpaUW == null) {
      items.push({ key: 'gpa', label: 'GPA', status: 'unknown', detail: `Typical admitted GPA about ${college.gpa.toFixed(2)} unweighted. Add your GPA.` });
    } else {
      const d = student.gpaUW - college.gpa;
      const status = d >= -0.03 ? (d >= 0.05 ? 'above' : 'meets') : d >= -0.2 ? 'close' : 'below';
      items.push({ key: 'gpa', label: 'GPA', status, detail: `${student.gpaUW.toFixed(2)} unweighted vs about ${college.gpa.toFixed(2)} typical.` });
    }

    // Course rigor
    const exp = expectedRigor(a);
    if (!student.hasCourses) {
      items.push({ key: 'rigor', label: 'Course rigor', status: 'unknown', detail: `Schools like this usually see about ${exp} advanced courses. Add your classes.` });
    } else {
      const r = student.rigor.index;
      const status = r >= exp ? (r >= exp + 2 ? 'above' : 'meets') : r >= exp - 1.5 ? 'close' : 'below';
      items.push({ key: 'rigor', label: 'Course rigor', status, detail: `Rigor score ${r.toFixed(1)} (${student.rigor.ap} AP) vs about ${exp} typical.` });
    }

    // Activities
    const tgt = ecTarget(a);
    if (!student.hasActivities) {
      items.push({ key: 'ec', label: 'Activities', status: 'unknown', detail: `Activity index of about ${tgt}+ is typical here. Add your activities.` });
    } else {
      const i = student.ec.index;
      const status = i >= tgt ? (i >= tgt + 15 ? 'above' : 'meets') : i >= tgt - 12 ? 'close' : 'below';
      items.push({ key: 'ec', label: 'Activities', status, detail: `Activity index ${i} (${student.ec.tier}) vs about ${tgt} typical.` });
    }

    // Academics (SAT, GPA, rigor) decide the verdict. Activities can only soften a "meets" to "close" because
    // colleges weigh them holistically and students often have not listed everything.
    const known = items.filter((i) => i.status !== 'unknown' && i.status !== 'na');
    const acad = known.filter((i) => i.key !== 'ec');
    const below = acad.filter((i) => i.status === 'below').length;
    const close = acad.filter((i) => i.status === 'close').length;
    const ec = items.find((i) => i.key === 'ec');
    let overall, summary;
    if (known.length < 2) { overall = 'unknown'; summary = 'Add more of your info to see how you compare.'; }
    else if (below === 0 && close <= 1) { overall = 'meets'; summary = 'You meet the typical standards.'; }
    else if (below <= 1 && below + close <= 2) { overall = 'close'; summary = 'Within reach, but one or two areas are under the typical admitted student.'; }
    else { overall = 'below'; summary = 'Below the typical admitted student in several areas.'; }
    if (overall === 'meets' && ec && ec.status === 'below') { overall = 'close'; summary = 'Your academics meet the standards; your activities are lighter than typical here.'; }
    const caution = a < 0.15 ? ' Even strong applicants are admitted at under 15% here, so treat it as a reach.' : '';
    return { items, overall, summary: summary + caution };
  }

  /* ---------- chance ---------- */

  const CATEGORIES = [
    { key: 'safety', label: 'Likely', min: 0.75 },
    { key: 'target', label: 'Target', min: 0.40 },
    { key: 'reach', label: 'Reach', min: 0.15 },
    { key: 'longshot', label: 'Long shot', min: 0 }
  ];
  const categoryOf = (p) => CATEGORIES.find((c) => p >= c.min);

  function chance(student, college) {
    const a = college.accept;
    if (!(a > 0 && a < 1)) return null;
    const parts = [];
    const useSat = !college.blind && college.sat25 && college.sat75 && student.sat.value != null;
    if (useSat) {
      const mean = (college.sat25 + college.sat75) / 2;
      const sd = Math.max(40, (college.sat75 - college.sat25) / 1.35);
      parts.push({ key: 'sat', w: 0.40, z: clamp((student.sat.value - mean) / sd, -3, 3) });
    }
    if (student.gpaUW != null) parts.push({ key: 'gpa', w: 0.35, z: clamp((student.gpaUW - college.gpa) / 0.18, -3, 3) });
    if (student.hasCourses) parts.push({ key: 'rigor', w: 0.25, z: clamp((student.rigor.index - expectedRigor(a)) / 2.5, -3, 3) });
    if (!parts.length) return null;

    const wSum = parts.reduce((s, p) => s + p.w, 0);
    let z = parts.reduce((s, p) => s + p.w * p.z, 0) / wSum;
    let used = parts.length;
    if (student.hasActivities) {
      const ecW = a < 0.20 ? 0.15 : a < 0.40 ? 0.10 : 0.05;
      z = (1 - ecW) * z + ecW * clamp((student.ec.index - 50) / 25, -2, 2);
      used++;
    }

    let lg = logit(a) + 1.15 * (z + 0.9);
    let stateNote = null;
    if (college.control === 'Public' && student.state) {
      if (student.state === college.state) { lg += 0.45; stateNote = 'in-state boost'; }
      else { lg -= 0.15; stateNote = 'out-of-state'; }
    }
    const cap = Math.min(0.95, 0.15 + 4 * a);
    const p = clamp(sigmoid(lg), 0.01, cap);
    const cat = categoryOf(p);
    return {
      p, cap, z, category: cat.key, categoryLabel: cat.label, stateNote,
      components: parts.map((x) => ({ key: x.key, z: Math.round(x.z * 100) / 100 })),
      confidence: used >= 4 ? 'good' : used === 3 ? 'fair' : 'low',
      usedSat: Boolean(useSat)
    };
  }

  function rank(student, colleges) {
    const out = [];
    for (const college of colleges) {
      const c = chance(student, college);
      if (c) out.push({ college, chance: c, standards: standards(student, college) });
    }
    return out.sort((x, y) => y.chance.p - x.chance.p);
  }

  return {
    satSummary, psatProjection, studentSat, rigorSummary, expectedRigor, ecTarget, buildStudent,
    standards, chance, rank, categoryOf, CATEGORIES, STATUS_RANK, _internals: { logit, sigmoid, clamp }
  };
});
