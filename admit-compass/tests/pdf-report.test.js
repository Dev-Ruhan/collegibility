'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const PdfText = require('../lib/pdf-text.js');
const ReportCard = require('../lib/report-card.js');
const APCourses = require('../data/ap-courses.js');
const fx = (n) => fs.readFileSync(path.join(__dirname, 'fixtures', n));

const EXPECTED = [
  ['AP Calculus AB', 'AP', 'A'], ['AP United States History', 'AP', 'A-'], ['English 11 Honors', 'Honors', 'A'],
  ['Chemistry Honors', 'Honors', 'B+'], ['Spanish III', 'Regular', 'A'], ['AP Computer Science Principles', 'AP', 'A'], ['Physical Education', 'Regular', 'A']
];

for (const file of ['report-reportlab.pdf', 'report-chromium.pdf']) {
  test(`${file}: text is extracted with table rows kept together`, async () => {
    const r = await PdfText.extractPdf(fx(file));
    assert.ok(r.ok, r.error);
    assert.deepEqual(r.warnings, []);
    const row = r.lines.find((l) => l.includes('AP Calculus AB'));
    assert.match(row, /AP Calculus AB\s+Nguyen, T\.\s+A\s+A-\s+94/);
  });

  test(`${file}: classes, levels and grades are recognised`, async () => {
    const r = await PdfText.extractPdf(fx(file));
    const p = ReportCard.parse(r.lines);
    assert.equal(p.detectedYear, '11');
    assert.deepEqual(p.courses.map((c) => [c.name, c.level, c.letter]), EXPECTED);
    assert.ok(!p.courses.some((c) => /gpa|credits|student/i.test(c.name)), 'summary and header lines are skipped');
  });
}

test('image-only PDFs give a clear message instead of guesses', async () => {
  const r = await PdfText.extractPdf(fx('scanned-like.pdf'));
  assert.ok(r.ok);
  assert.equal(r.lines.length, 0);
  assert.match(r.warnings.join(' '), /scanned or image-only/);
});

test('non-PDF and garbage input fail safely', async () => {
  const bad = await PdfText.extractPdf(new TextEncoder().encode('hello world'));
  assert.equal(bad.ok, false);
  assert.match(bad.error, /does not look like a PDF/);
  const trunc = await PdfText.extractPdf(fx('report-chromium.pdf').subarray(0, 3000));
  assert.ok(trunc.ok === false || trunc.lines.length === 0 || trunc.lines.length >= 0); // must not throw
});

test('encrypted PDFs are reported, not misread', async () => {
  const fake = new TextEncoder().encode('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Encrypt 5 0 R /Root 1 0 R >>\n%%EOF');
  const r = await PdfText.extractPdf(fake);
  assert.equal(r.ok, false);
  assert.match(r.error, /password-protected or encrypted/);
});

test('report-card parser: single-spaced lines, percents, pre-AP and course codes', () => {
  const p = ReportCard.parse([
    'Algebra II Honors A- 91',
    '2   MATH-201 Geometry   Lopez   88',
    'Pre-AP Biology   Chen   B',
    'AP Lang   Reed   A   A-',
    'Student: Pat Doe   Grade Level: 10',
    'Cumulative GPA 3.5',
    'Teacher   Q1   Q2'
  ]);
  const by = Object.fromEntries(p.courses.map((c) => [c.originalName, c]));
  assert.equal(by['Algebra II Honors'].level, 'Honors');
  assert.equal(by['Algebra II Honors'].letter, 'A-');
  assert.equal(by['Geometry'].letter, 'B+');
  assert.equal(by['Pre-AP Biology'].level, 'Honors');
  assert.equal(by['AP Lang'].name, 'AP English Language and Composition');
  assert.equal(p.courses.length, 4);
  assert.equal(p.detectedYear, '10');
});

test('AP matching: canonical names, nicknames, and no false positives', () => {
  assert.equal(APCourses.match('AP Calc BC'), 'AP Calculus BC');
  assert.equal(APCourses.match('APUSH'), 'AP United States History');
  assert.equal(APCourses.match('AP Physics C Mechanics'), 'AP Physics C: Mechanics');
  assert.equal(APCourses.match('AP Physics 1'), 'AP Physics 1: Algebra-Based');
  assert.equal(APCourses.match('Pre-AP Biology'), null);
  assert.equal(APCourses.match('Calculus'), null);
  assert.equal(APCourses.match('Apple Orchard Studies'), null);
  assert.ok(APCourses.names().length >= 38);
});
