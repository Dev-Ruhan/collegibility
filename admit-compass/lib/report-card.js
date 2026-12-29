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

  /* ---------- which grade (9-12) was each class taken in? ----------
   * A transcript lists several years, and usually also prints the student's CURRENT grade at the top.
   * So the year comes from, in order: the row itself, the section or column heading above it, and only
   * then the grade at the top. When that last guess is not trustworthy the year is left blank. */

  const WORD_GRADE = { freshman: 9, sophomore: 10, junior: 11, senior: 12, ninth: 9, tenth: 10, eleventh: 11, twelfth: 12 };
  const GRADE_MARK = /\b(?:grade|gr|grd)\.?\s*(?:level|lvl)?\s*[:#-]?\s*(0?9|10|11|12)(?![\d.%])(?!\s*(?:st|nd|rd|th)?\s*(?:period|quarter))|\b(9|10|11|12)\s?th[\s-]*(?:grade|gr)\b|\b(ninth|tenth|eleventh|twelfth)[\s-]+grade\b|\b(freshman|sophomore|junior|senior)\s+year\b/gi;
  const SCHOOL_YEAR = /\b(20\d\d)\s*[-\u2013\u2014/]\s*(20\d\d|\d\d)\b|\b(fall|autumn|spring|summer)\s+(?:semester\s+|term\s+)?(20\d\d)\b/gi;
  const INFO_LINE = /\b(student|name|id|dob|birth|counselor|homeroom|address|current)\b/i;

  const gradeMarks = (line) => [...line.matchAll(GRADE_MARK)].map((m) => String(Number(m[1] || m[2]) || WORD_GRADE[(m[3] || m[4]).toLowerCase()]));
  /** School years as the year they start in: "2024-25" and "Spring 2025" are both 2024. */
  function schoolYears(line) {
    const out = [];
    for (const m of line.matchAll(SCHOOL_YEAR)) {
      if (m[1]) { if (Number(m[2]) % 100 === (Number(m[1]) + 1) % 100) out.push(Number(m[1])); }
      else out.push(Number(m[4]) - (/spring|summer/i.test(m[3]) ? 1 : 0));
    }
    return out;
  }
  const splitCells = (line) => line.split(/\s{2,}|\t+/).map((c) => c.trim()).filter(Boolean);
  const isGradeColumn = (c) => /^(gr|grd|grade)\.?\s*(level|lvl)$|^gr\.?$/i.test(c);

  /** Side-by-side years: "English 9  A   English 10  B" -> one piece per course. */
  function splitColumns(line) {
    const parts = [];
    let cur = [], graded = false;
    for (const c of splitCells(line)) {
      const isName = !isGradeCell(c) && !isPeriodCell(c) && letters(c) >= 3;
      if (isName && graded) { parts.push(cur); cur = []; graded = false; }
      if (isGradeCell(c) && cur.length) graded = true;
      cur.push(c);
    }
    if (cur.length) parts.push(cur);
    return parts.map((x) => x.join('   '));
  }

  function parse(lines) {
    const found = [];
    const skipped = [];
    const pairs = [];          // [grade, school year] printed on the same line
    const allYears = new Set();
    let headerGrade = null;    // the student's grade as printed at the top
    let section = {};          // what the latest heading said: {grade} and/or {sy}
    let columns = null;        // the same, for years printed side by side
    let gradeCol = -1;         // position of a "Grade Level" column, if the table has one
    const sectionGrades = new Set();

    const add = (text, where) => {
      const r = parseLine(text);
      if (!r) return false;
      const name = cleanName(r.nameCell);
      if (name) found.push({ name, grades: r.grades, where });
      return Boolean(name);
    };

    for (const line of lines || []) {
      const summary = /\b(gpa|credits? earned|total credits|cumulative|class rank)\b/i.test(line);
      const marks = gradeMarks(line), years = schoolYears(line);
      const cells = splitCells(line);
      const row = summary ? null : parseLine(line);

      if (!row) {
        const info = INFO_LINE.test(line);
        if (!summary) years.forEach((y) => allYears.add(y));
        if (marks.length === 1 && years.length === 1 && !summary) pairs.push([Number(marks[0]), years[0]]);
        if (summary) { /* totals never start a section */ }
        else if (marks.length === 1 && info) headerGrade = headerGrade || marks[0];
        else if (marks.length > 1 || years.length > 1) {
          columns = marks.length >= years.length ? marks.map((g) => ({ grade: g })) : years.map((y) => ({ sy: y }));
          marks.forEach((g) => sectionGrades.add(g));
        } else if (marks.length === 1) {
          section = { grade: marks[0], sy: years[0] }; columns = null; sectionGrades.add(marks[0]);
        } else if (years.length === 1 && !info) {
          section = section.grade && section.sy == null ? { grade: section.grade, sy: years[0] } : { sy: years[0] }; columns = null;
        } else if (years.length === 1) section = { sy: years[0] };
        const at = cells.findIndex(isGradeColumn);
        if (at >= 0 && cells.length >= 3) gradeCol = at;
        skipped.push(line);
        continue;
      }

      if (columns) {
        const parts = splitColumns(line);
        // A short row cannot be matched to its column safely, so its year stays blank.
        let any = false;
        parts.forEach((part, i) => { any = add(part, parts.length === columns.length ? columns[i] : { unsure: true }) || any; });
        if (!any) skipped.push(line);
        continue;
      }
      const cell = gradeCol >= 0 && /^(0?9|10|11|12)$/.test(cells[gradeCol] || '') ? String(Number(cells[gradeCol])) : null;
      years.forEach((y) => allYears.add(y));
      const own = cell ? { grade: cell } : marks.length === 1 ? { grade: marks[0] } : years.length === 1 ? { sy: years[0] } : section;
      if (!add(line, own)) skipped.push(line);
    }

    // A single heading with no student line above it ("Grade Level: 11") is the header itself.
    if (!headerGrade && sectionGrades.size === 1) headerGrade = [...sectionGrades][0];

    // Turn school years into grades: from a line that names both, otherwise the newest year is the current grade.
    let base = null;
    const offsets = new Set(pairs.map(([g, y]) => y - g));
    if (offsets.size === 1) base = [...offsets][0];
    else if (!offsets.size && headerGrade && allYears.size) base = Math.max(...allYears) - Number(headerGrade);
    const fromYear = (sy) => { const g = base == null || sy == null ? NaN : sy - base; return g >= 9 && g <= 12 ? String(g) : null; };

    // Is the one grade at the top believable for every class? Not on a transcript, not for more classes than fit
    // in a year, and not when a class name says otherwise ("English 9" for an 11th grader).
    const text = (lines || []).join('\n');
    const nameGrade = (n) => (/\b(?:english|ela|language arts|pe|physical education|health)\s+(9|10|11|12)\b/i.exec(n) || [])[1];
    const oneYear = sectionGrades.size <= 1 && allYears.size <= 1;
    const suspicious = oneYear && (/\btranscript\b/i.test(text) || found.length > 10 || found.some((f) => nameGrade(f.name) && headerGrade && nameGrade(f.name) !== headerGrade));

    const out = [];
    const seen = new Set();
    for (const f of found) {
      let year = null;
      if (!suspicious && !f.where.unsure) {
        year = f.where.grade || fromYear(f.where.sy);
        if (!year && f.where.sy == null && oneYear) year = headerGrade;
      }
      const key = f.name.toLowerCase() + '|' + (year || '');
      if (seen.has(key)) continue;
      seen.add(key);
      const final = f.grades[f.grades.length - 1];
      const level = detectLevel(f.name);
      const apMatch = level === 'AP' ? APCourses.match(f.name) : null;
      out.push({ name: apMatch || f.name, originalName: f.name, level, grades: f.grades, grade: final, letter: GPA.toLetter(final), credits: 1, year });
    }
    return { courses: out, skipped, detectedYear: headerGrade };
  }

  return { parse, parseLine, detectLevel, cleanName };
});
