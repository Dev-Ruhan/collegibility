'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const PdfText = require('../lib/pdf-text.js');
const { parse } = require('../lib/sat-report.js');
const one = (lines) => { const r = parse(lines); assert.equal(r.sittings.length, 1, JSON.stringify(r)); return r.sittings[0]; };

test('SAT report: score, range, average and benchmark lines are told apart', () => {
  assert.deepEqual(one(['SAT Score Report', 'Name: Pat Doe   Tested on: October 4, 2025   Printed December 1, 2025', 'Your Total Score', '1400   400\u20131600', 'Score Range: 1360\u20131440   94th percentile', 'Average score (all testers): 1050',
    'Section Scores', 'Reading and Writing', '690   200\u2013800', 'Score range 660\u2013720', 'Average 530', 'Math', '710   200 to 800', 'Average 520']), { date: '2025-10', ebrw: 690, math: 710, total: 1400 });
});
test('SAT report: sections side by side, either order, and scores above labels', () => {
  assert.deepEqual(one(['SAT  March 8, 2025', 'Total Score   1490', 'Reading and Writing      Math', '730      760', '700-760   730-790']), { date: '2025-03', ebrw: 730, math: 760, total: 1490 });
  assert.deepEqual(one(['Math      Reading and Writing      Total', '760      730      1490']), { date: '', ebrw: 730, math: 760, total: 1490 });
  assert.deepEqual(one(['1320', 'Total Score', '640', 'Evidence-Based Reading and Writing', '680', 'Math']), { date: '', ebrw: 640, math: 680, total: 1320 });
});
test('SAT report: a score history gives one sitting per row', () => {
  const r = parse(['SAT Scores', 'Date   Total   Reading and Writing   Math', 'Oct 4, 2025   1400   690   710', 'March 8, 2025   1350   700   650']);
  assert.deepEqual(r.sittings, [{ date: '2025-10', ebrw: 690, math: 710, total: 1400 }, { date: '2025-03', ebrw: 700, math: 650, total: 1350 }]);
});
test('SAT report: PSAT reports are recognised and kept apart', () => {
  const r = parse(['PSAT/NMSQT Score Report', 'October 15, 2025', 'Total Score 1280   320\u20131520', 'Reading and Writing 650   160\u2013760', 'Math 630   160\u2013760', 'Prepare for the SAT']);
  assert.equal(r.kind, 'nmsqt'); assert.equal(r.sittings[0].total, 1280);
  assert.equal(parse(['PSAT 8/9', 'Total Score 1000']).kind, '89'); assert.equal(parse(['PSAT 10', 'Total Score 1000']).kind, '10');
});
test('SAT report: total only, and nothing at all when the scores are missing or do not make sense', () => {
  assert.deepEqual(one(['SAT', 'Total: 1290']), { date: '', ebrw: null, math: null, total: 1290 });
  for (const lines of [[], ['Westview High School', 'Algebra II   A   94', 'Math 101   B'], ['Total Credits 24', 'Math   A'], ['Total Score   1999'], ['Average SAT total 1050']]) assert.equal(parse(lines).sittings.length, 0, JSON.stringify(lines));
});
for (const f of ['sat-report.pdf', 'sat-report-columns.pdf']) test(`${f}: scores are read from a real PDF`, async () => {
  const r = await PdfText.extractPdf(fs.readFileSync(path.join(__dirname, 'fixtures', f)));
  assert.ok(r.ok, r.error);
  assert.deepEqual(parse(r.lines).sittings, [{ date: '2025-10', ebrw: 690, math: 710, total: 1400 }], r.lines.join('\n'));
});
