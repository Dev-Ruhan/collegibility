/*
 * ap-courses.js — College Board AP courses (grouped as in the AP course catalogue) plus common
 * report-card nicknames used to recognise them in a PDF. The list changes occasionally, so the
 * app also lets students add an "Other AP course".
 */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.APCourses = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // [name, [aliases]]
  const GROUPS = [
    ['Arts', [
      ['AP 2-D Art and Design', ['ap 2d art', 'ap 2-d art', 'ap two dimensional art']],
      ['AP 3-D Art and Design', ['ap 3d art', 'ap 3-d art']],
      ['AP Art History', ['ap art hist']],
      ['AP Drawing', ['ap drawing']],
      ['AP Music Theory', ['ap music']]
    ]],
    ['English', [
      ['AP English Language and Composition', ['ap english language', 'ap eng lang', 'ap lang', 'ap english lang', 'ap language and composition', 'ap lang and comp']],
      ['AP English Literature and Composition', ['ap english literature', 'ap eng lit', 'ap lit', 'ap english lit', 'ap literature and composition', 'ap lit and comp']]
    ]],
    ['History and Social Sciences', [
      ['AP African American Studies', ['ap african american', 'ap aa studies']],
      ['AP Comparative Government and Politics', ['ap comparative gov', 'ap comp gov', 'ap comparative government']],
      ['AP European History', ['ap euro', 'ap european hist', 'ap european']],
      ['AP Human Geography', ['ap human geo', 'aphg', 'ap hug']],
      ['AP Macroeconomics', ['ap macro', 'ap macroeconomic']],
      ['AP Microeconomics', ['ap micro', 'ap microeconomic']],
      ['AP Psychology', ['ap psych', 'ap psychology']],
      ['AP United States Government and Politics', ['ap us government', 'ap us gov', 'ap american government', 'ap american gov', 'ap government', 'ap gov', 'ap u s government']],
      ['AP United States History', ['ap us history', 'ap us hist', 'apush', 'ap american history', 'ap u s history', 'ap united states hist']],
      ['AP World History: Modern', ['ap world history', 'ap world hist', 'ap world', 'apwh']]
    ]],
    ['Math and Computer Science', [
      ['AP Calculus AB', ['ap calc ab', 'ap calculus a b', 'ap calculus ab']],
      ['AP Calculus BC', ['ap calc bc', 'ap calculus b c', 'ap calculus bc']],
      ['AP Computer Science A', ['ap comp sci a', 'ap csa', 'ap computer science a', 'ap cs a', 'ap java']],
      ['AP Computer Science Principles', ['ap csp', 'ap comp sci principles', 'ap computer science principles', 'ap cs principles']],
      ['AP Precalculus', ['ap pre calculus', 'ap precalc', 'ap pre calc']],
      ['AP Statistics', ['ap stats', 'ap statistics', 'ap stat']]
    ]],
    ['Sciences', [
      ['AP Biology', ['ap bio', 'ap biology']],
      ['AP Chemistry', ['ap chem', 'ap chemistry']],
      ['AP Environmental Science', ['ap environmental', 'apes', 'ap enviro', 'ap env sci']],
      ['AP Physics 1: Algebra-Based', ['ap physics 1', 'ap physics i', 'ap phys 1']],
      ['AP Physics 2: Algebra-Based', ['ap physics 2', 'ap physics ii', 'ap phys 2']],
      ['AP Physics C: Electricity and Magnetism', ['ap physics c e m', 'ap physics c em', 'ap physics c electricity', 'ap physics c e&m']],
      ['AP Physics C: Mechanics', ['ap physics c mechanics', 'ap physics c mech', 'ap physics c']]
    ]],
    ['World Languages and Cultures', [
      ['AP Chinese Language and Culture', ['ap chinese']],
      ['AP French Language and Culture', ['ap french']],
      ['AP German Language and Culture', ['ap german']],
      ['AP Italian Language and Culture', ['ap italian']],
      ['AP Japanese Language and Culture', ['ap japanese']],
      ['AP Latin', ['ap latin']],
      ['AP Spanish Language and Culture', ['ap spanish language', 'ap spanish lang', 'ap spanish']],
      ['AP Spanish Literature and Culture', ['ap spanish literature', 'ap spanish lit']]
    ]],
    ['AP Capstone', [
      ['AP Seminar', ['ap seminar']],
      ['AP Research', ['ap research']]
    ]]
  ];

  const ALL = [];
  for (const [group, list] of GROUPS) for (const [name, aliases] of list) ALL.push({ name, group, aliases });

  const norm = (s) => String(s || '').toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Longest alias first so "ap physics c mechanics" wins over "ap physics c".
  const INDEX = [];
  for (const c of ALL) {
    INDEX.push([norm(c.name), c.name]);
    for (const a of c.aliases) INDEX.push([norm(a), c.name]);
  }
  INDEX.sort((a, b) => b[0].length - a[0].length);

  /** Returns the canonical AP course name for report-card text such as "AP Calc AB (H)", or null. */
  function match(text) {
    const n = ' ' + norm(text) + ' ';
    if (!/\bap\b|\bapush\b|\bapes\b|\bapwh\b|\baphg\b/.test(n)) return null;
    if (/\bpre ap\b/.test(n)) return null;
    for (const [key, name] of INDEX) {
      if (n.includes(' ' + key + ' ') || (key.split(' ').length === 1 && n.includes(' ' + key + ' '))) return name;
    }
    // "AP Calculus" with no AB/BC is ambiguous: leave it as a generic AP so the student can pick.
    return null;
  }

  const names = () => ALL.map((c) => c.name);

  return { GROUPS, ALL, match, names, norm };
});
