/*
 * report-card.js — turns text lines from a report-card PDF into proposed course rows.
 * It is a heuristic: layouts differ between schools, so the app always shows the result in an editable
 * review table and imports nothing until the student confirms it.
 */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./gpa.js'), require('../data/ap-courses.js'));
  else root.ReportCard = factory(root.GPA, root.APCourses);
})(typeof self !== 'undefined' ? self : this, function (GPA, APCourses) {
  'use strict';

  const GRADE_CELL = /^([A-D][+-]?|F)$/i;
  const PERCENT_CELL = /^(\d{1,3}(\.\d+)?)\s*%?$/;
  const HEADER_START = /^(student|name|id|student id|grade level|grade|school|school year|gpa|cumulative|total|credits?|attendance|absences?|days|tardies|tardy|page|report card|progress report|teacher|counselor|term|semester|quarter|period|per|course|date|address|parent|guardian|year|weighted|unweighted|rank|class rank|comments?|legend|key|scale|honor roll|print|issued)\b/i;

  const isPeriodCell = (c) => /^\d{1,2}$/.test(c) || /^(per|period|pd)\.?\s*\d{1,2}[A-Za-z]?$/i.test(c) || /^[A-H]\d?$/.test(c) && c.length <= 2 && false;
  const isGradeCell = (c) => GRADE_CELL.test(c) || (PERCENT_CELL.test(c) && parseFloat(c) >= 40 && parseFloat(c) <= 110);
  const letters = (s) => (s.match(/[A-Za-z]/g) || []).length;

  function detectLevel(name) {
    const n = ' ' + name.toLowerCase().replace(/[^a-z0-9+]+/g, ' ') + ' ';
    if (/\bpre ?ap\b/.test(n)) return 'Honors';
    if (/\bap\b|\badvanced placement\b/.test(n)) return 'AP';
    if (/\bib\b|\binternational baccalaureate\b|\bib (hl|sl)\b/.test(n)) return 'IB';
    if (/\b(dual|de|dual enrollment|college credit|ccp|pseo|early college)\b/.test(n)) return 'Dual enrollment';
    if (/\b(hon|honors?|hnrs?|hnr|gifted|accelerated|accel|h)\b/.test(n) && !/\bhonors? (society|roll)\b/.test(n)) return 'Honors';
    return 'Regular';
  }

  function cleanName(raw) {
    let n = raw.replace(/\s+/g, ' ').trim();
    n = n.replace(/^[A-Z]{2,5}[- ]?\d{3,4}[A-Z]?\s+(?=[A-Za-z])/, ''); // course codes like "MATH-101 "
    n = n.replace(/\s*\((?:H|AP|CP|ACC)\)\s*$/i, '');
    return n.trim();
  }

  function parseLine(line) {
    const cells = line.split(/\s{2,}|\t+/).map((c) => c.trim()).filter(Boolean);
    let nameCell = null, grades = [];
    if (cells.length >= 2) {
      const nameIdx = cells.findIndex((c) => !isPeriodCell(c) && !isGradeCell(c) && letters(c) >= 3 && !/,/.test(c));
      if (nameIdx < 0) return null;
      nameCell = cells[nameIdx];
      grades = cells.slice(nameIdx + 1).filter(isGradeCell);
    } else {
      // single-spaced line: trailing grade tokens after the course name
      const toks = line.trim().split(/\s+/);
      const tail = [];
      while (toks.length > 1 && isGradeCell(toks[toks.length - 1]) && tail.length < 6) tail.unshift(toks.pop());
      if (!tail.length) return null;
      nameCell = toks.join(' ').replace(/^\d{1,2}\s+/, '');
      grades = tail;
    }
    if (!nameCell || letters(nameCell) < 3 || /[:]/.test(nameCell) || HEADER_START.test(nameCell)) return null;
    if (!grades.length) return null;
    return { nameCell, grades };
  }

  function parse(lines) {
    const out = [];
    const skipped = [];
    const seen = new Set();
    let detectedYear = null;
    for (const line of lines || []) {
      const ym = /\bgrade(?:\s*level)?\s*[:#]?\s*(9|10|11|12)\b/i.exec(line);
      if (ym && !detectedYear) detectedYear = ym[1];
      if (/\b(gpa|credits? earned|total credits|cumulative|class rank)\b/i.test(line)) { skipped.push(line); continue; }
      const r = parseLine(line);
      if (!r) { skipped.push(line); continue; }
      const name = cleanName(r.nameCell);
      if (!name || seen.has(name.toLowerCase())) continue;
      seen.add(name.toLowerCase());
      const final = r.grades[r.grades.length - 1];
      const level = detectLevel(name);
      const apMatch = level === 'AP' ? APCourses.match(name) : null;
      out.push({
        name: apMatch || name,
        originalName: name,
        level,
        grades: r.grades,
        grade: final,
        letter: GPA.toLetter(final),
        credits: 1,
        year: detectedYear
      });
    }
    return { courses: out, skipped, detectedYear };
  }

  return { parse, parseLine, detectLevel, cleanName };
});
