/*
 * gpa.js — grade parsing and GPA math (4.0 scale, plus-minus). Pure functions.
 * Schools differ, so the point values and weighting bonuses are parameters with common defaults.
 */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.GPA = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const POINTS = { 'A+': 4.0, A: 4.0, 'A-': 3.7, 'B+': 3.3, B: 3.0, 'B-': 2.7, 'C+': 2.3, C: 2.0, 'C-': 1.7, 'D+': 1.3, D: 1.0, 'D-': 0.7, F: 0 };
  const LEVELS = ['Regular', 'Honors', 'AP', 'IB', 'Dual enrollment'];
  const DEFAULT_BONUS = { Regular: 0, Honors: 0.5, AP: 1.0, IB: 1.0, 'Dual enrollment': 1.0 };

  /** Accepts "A-", "b+", "92", "92.5%" and returns a canonical letter (or null if unreadable/blank). */
  function toLetter(raw) {
    if (raw == null) return null;
    const s = String(raw).trim().toUpperCase().replace(/\s+/g, '');
    if (!s) return null;
    if (POINTS[s] !== undefined) return s;
    const num = parseFloat(s.replace('%', ''));
    if (Number.isNaN(num) || num < 0 || num > 110) return null;
    if (num >= 97) return 'A+';
    if (num >= 93) return 'A';
    if (num >= 90) return 'A-';
    if (num >= 87) return 'B+';
    if (num >= 83) return 'B';
    if (num >= 80) return 'B-';
    if (num >= 77) return 'C+';
    if (num >= 73) return 'C';
    if (num >= 70) return 'C-';
    if (num >= 67) return 'D+';
    if (num >= 63) return 'D';
    if (num >= 60) return 'D-';
    return 'F';
  }

  const pointsFor = (letter) => (letter && POINTS[letter] !== undefined ? POINTS[letter] : null);

  /**
   * courses: [{grade, level, credits, year}]. Courses without a readable grade are "in progress":
   * they are skipped for GPA. Returns {uw, w, credits, counted, byYear}.
   */
  function compute(courses, bonus) {
    const b = Object.assign({}, DEFAULT_BONUS, bonus || {});
    let uwSum = 0, wSum = 0, credits = 0, counted = 0;
    const years = {};
    for (const c of courses || []) {
      const letter = toLetter(c.grade);
      const p = pointsFor(letter);
      if (p == null) continue;
      const cr = Number(c.credits) > 0 ? Number(c.credits) : 1;
      const bonusPts = p > 0 ? (b[c.level] || 0) : 0; // no weighting bonus for failing grades
      uwSum += p * cr; wSum += (p + bonusPts) * cr; credits += cr; counted++;
      const y = String(c.year || '');
      if (y) {
        years[y] = years[y] || { uw: 0, w: 0, credits: 0 };
        years[y].uw += p * cr; years[y].w += (p + bonusPts) * cr; years[y].credits += cr;
      }
    }
    const round = (n) => Math.round(n * 100) / 100;
    const byYear = {};
    for (const [y, v] of Object.entries(years)) byYear[y] = { uw: round(v.uw / v.credits), w: round(v.w / v.credits), credits: v.credits };
    return {
      uw: credits ? round(uwSum / credits) : null,
      w: credits ? round(wSum / credits) : null,
      credits, counted, byYear
    };
  }

  return { POINTS, LEVELS, DEFAULT_BONUS, toLetter, pointsFor, compute };
});
