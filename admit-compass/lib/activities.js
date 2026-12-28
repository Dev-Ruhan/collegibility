/*
 * activities.js — turns extracurriculars, clubs, nonprofit/volunteer work and jobs into one 0-100 index.
 * This is a transparent heuristic inspired by the "activity tier" idea many counsellors use: depth, leadership
 * and the level of recognition matter more than the number of activities. It is NOT how any college scores applicants.
 */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Activities = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const KINDS = [
    ['extracurricular', 'Extracurricular (sports, arts, academics)'],
    ['club', 'Club or organisation'],
    ['nonprofit', 'Nonprofit or volunteering'],
    ['work', 'Job or family responsibility'],
    ['other', 'Other']
  ];
  const ROLES = [
    ['member', 'Member', 0],
    ['contributor', 'Active contributor', 1],
    ['leader', 'Officer, captain or leader', 3],
    ['founder', 'Founder or president', 4]
  ];
  const LEVELS = [
    ['school', 'School', 1],
    ['local', 'Local or community', 2],
    ['regional', 'Regional', 3],
    ['state', 'State', 5],
    ['national', 'National', 8],
    ['international', 'International', 10]
  ];

  const roleBonus = (k) => (ROLES.find((r) => r[0] === k) || [0, 0, 0])[2];
  const levelPts = (k) => (LEVELS.find((l) => l[0] === k) || [0, 0, 1])[2];

  /** Points for one activity (max 15): recognition level + leadership + commitment (years and hours). */
  function score(a) {
    const years = Array.isArray(a.years) ? a.years.length : 0;
    const hours = Math.max(0, Number(a.hours) || 0) * Math.max(0, Number(a.weeks) || 0) * Math.max(1, years);
    const commitment = Math.min(4, years * 0.75) + Math.min(3, hours / 150);
    return Math.min(15, levelPts(a.level) + roleBonus(a.role) + commitment);
  }

  function tier(index) {
    if (index >= 75) return 'Exceptional';
    if (index >= 55) return 'Strong';
    if (index >= 35) return 'Solid';
    if (index > 0) return 'Developing';
    return 'None yet';
  }

  /** Index uses the 10 strongest activities (the Common App allows 10) with diminishing returns. */
  function summarize(list) {
    const scored = (list || []).map((a) => ({ a, pts: score(a) })).sort((x, y) => y.pts - x.pts);
    const total = scored.slice(0, 10).reduce((s, x) => s + x.pts, 0);
    const index = Math.round(100 * (1 - Math.exp(-total / 38)));
    return { total: Math.round(total * 10) / 10, index, tier: tier(index), count: scored.length, scored };
  }

  return { KINDS, ROLES, LEVELS, score, summarize, tier };
});
