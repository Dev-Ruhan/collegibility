/*
 * sat-report.js — finds SAT (or PSAT) scores in the text of a score report.
 * Reports print many other numbers: score ranges, averages, benchmarks, percentiles. Those are removed first, then
 * a result is trusted only when Reading & Writing + Math equals the printed total, or when both sections are clearly
 * labelled. The app always shows the result for the student to confirm; nothing is saved from here.
 */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SatReport = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const LIMITS = { sat: [200, 800], nmsqt: [160, 760], '10': [160, 760], '89': [120, 720] };
  const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const DATE = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+(?:\d{1,2}(?:st|nd|rd|th)?,?\s+)?(20\d\d)\b|\b(\d{1,2})\/\d{1,2}\/(20\d\d)\b|\b(20\d\d)-(\d\d)-\d\d\b/i;
  const NOT_TEST_DATE = /birth|\bdob\b|born|print|creat|generat|download|graduat|expire|as of|updated|report date/i;
  const RW = /(?:evidence[- ]based\s+)?reading\s*(?:and|&)(?:\s*writing)?|\bebrw\b|\berw\b/i;
  const MATH = /\bmath(?:ematics)?\b/i;
  const TOTAL = /\btotal\b|\bcomposite\b/i;

  function readDate(line) {
    const m = DATE.exec(line);
    if (!m) return '';
    if (m[1]) return `${m[2]}-${String(MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1).padStart(2, '0')}`;
    const [y, mo] = m[3] ? [m[4], Number(m[3])] : [m[5], Number(m[6])];
    return mo >= 1 && mo <= 12 ? `${y}-${String(mo).padStart(2, '0')}` : '';
  }

  /** Drops ranges ("400-1600", "700 to 760", "out of 800") and averages or benchmarks, which are not the student's scores. */
  function clean(line) {
    return line
      .replace(/\b\d{3,4}\s*(?:-|\u2010|\u2011|\u2012|\u2013|\u2014|to|through)\s*\d{3,4}\b/gi, ' ')
      .replace(/(?:out of|\/)\s*(?:800|1600|760|1520|720|1440)\b/gi, ' ')
      .replace(/\b(?:average|avg|mean|benchmark|superscore|percentile)[^\d]{0,60}\d{3,4}\b/gi, ' ');
  }
  // No lookbehind here: older Safari versions cannot even load a script that contains one.
  const numbers = (line) => [...line.matchAll(/(^|[^\d.,-])(\d{3,4})(?![\d%]|[.,]\d)/g)].map((m) => Number(m[2])).filter((n) => n % 10 === 0);

  function detectKind(text) {
    const sat = /400\s*(?:-|\u2013|\u2014|to)\s*1600/i.test(text);
    if (sat) return 'sat';
    if (/PSAT\s*(?:\u2122|\u00ae)?\s*8\s*\/\s*9/i.test(text) || /240\s*(?:-|\u2013|\u2014|to)\s*1440/i.test(text)) return '89';
    if (/PSAT/i.test(text) || /320\s*(?:-|\u2013|\u2014|to)\s*1520/i.test(text)) return /PSAT\s*10\b/i.test(text) && !/NMSQT/i.test(text) ? '10' : 'nmsqt';
    return 'sat';
  }

  function parse(lines) {
    const raw = (lines || []).map(String);
    const kind = detectKind(raw.join('\n'));
    const [lo, hi] = LIMITS[kind];
    const isSection = (n) => n >= lo && n <= hi;
    const isTotal = (n) => n >= 2 * lo && n <= 2 * hi;
    const text = raw.map(clean);

    // A score history: one row per test date, with the total and both sections on the row.
    const rows = [];
    raw.forEach((line, i) => {
      const date = readDate(line), n = numbers(text[i]);
      if (!date || n.length < 3 || NOT_TEST_DATE.test(line)) return;
      const head = raw.slice(Math.max(0, i - 6), i).reverse().find((l) => RW.test(l) && MATH.test(l)) || '';
      const mathFirst = head && head.search(MATH) < head.search(RW);
      for (let t = 0; t < n.length; t++) {
        const rest = n.filter((_, k) => k !== t).slice(0, 2);
        if (rest.length === 2 && isTotal(n[t]) && rest.every(isSection) && rest[0] + rest[1] === n[t]) {
          rows.push({ date, ebrw: rest[mathFirst ? 1 : 0], math: rest[mathFirst ? 0 : 1], total: n[t] });
          return;
        }
      }
    });
    if (rows.length) return { kind, sittings: rows, checked: true };

    // One report: gather the numbers near each label, nearest first.
    const near = { rw: [], math: [], total: [] };
    const push = (key, value, d) => { if ((key === 'total' ? isTotal : isSection)(value)) near[key].push({ value, d }); };
    text.forEach((line, i) => {
      const labels = [['rw', RW], ['math', MATH], ['total', TOTAL]].map(([key, re]) => [key, line.search(re)]).filter((x) => x[1] >= 0).sort((a, b) => a[1] - b[1]);
      if (!labels.length) return;
      labels.forEach(([key, at], k) => {
        const end = k + 1 < labels.length ? labels[k + 1][1] : line.length;
        numbers(line.slice(at, end)).forEach((v, j) => push(key, v, j * 0.5));
      });
      for (let step = 1; step <= 4; step++) {
        const below = text[i + step];
        if (below == null) break;
        const n = numbers(below);
        // Labels side by side with the scores in the same order on a line underneath.
        if (labels.length > 1 && n.length === labels.length) labels.forEach(([key], k) => push(key, n[k], step));
        else if (labels.length === 1) {
          if ([RW, MATH, TOTAL].some((re) => re.test(below))) break;
          n.forEach((v, j) => push(labels[0][0], v, step + j * 0.5));
        }
      }
      if (labels.length === 1 && i > 0 && ![RW, MATH, TOTAL].some((re) => re.test(text[i - 1]))) numbers(text[i - 1]).forEach((v) => push(labels[0][0], v, 2.5)); // score printed above its label
    });

    const testLine = raw.find((l) => /test(?:ed|ing)?\s*(?:on|date|day)|administ|date of test/i.test(l) && readDate(l)) || raw.find((l) => /\bP?SAT\b/.test(l) && readDate(l) && !NOT_TEST_DATE.test(l)) || raw.find((l) => readDate(l) && !NOT_TEST_DATE.test(l));
    const date = testLine ? readDate(testLine) : '';

    let best = null;
    for (const r of near.rw) for (const m of near.math) for (const t of near.total) {
      if (r.value + m.value !== t.value) continue;
      const d = r.d + m.d + t.d;
      if (!best || d < best.d) best = { d, ebrw: r.value, math: m.value, total: t.value };
    }
    if (best) return { kind, sittings: [{ date, ebrw: best.ebrw, math: best.math, total: best.total }], checked: true };

    const first = (list, max) => { const s = list.filter((x) => x.d <= max).sort((a, b) => a.d - b.d); return s.length ? s[0].value : null; };
    const ebrw = first(near.rw, 2), math = first(near.math, 2), total = first(near.total, 2);
    if (ebrw != null && math != null) return { kind, sittings: [{ date, ebrw, math, total: ebrw + math }], checked: false };
    if (total != null) return { kind, sittings: [{ date, ebrw: null, math: null, total }], checked: false };
    return { kind, sittings: [], checked: false };
  }

  return { parse, readDate, detectKind };
});
