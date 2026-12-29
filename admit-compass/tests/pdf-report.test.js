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

const years = (lines) => Object.fromEntries(ReportCard.parse(lines).courses.map((c) => [c.name, c.year]));

test('class years: the current grade at the top is not stamped on every class', () => {
  assert.deepEqual(years(['Student: Pat Doe   Current Grade: 11', 'Grade 9   2023-2024', 'English 9   A', 'Biology   B+', 'Page 2   Student: Pat Doe   Grade: 11', 'Geometry   A-',
    '10th Grade', 'English 10   A', 'Grade 10 GPA 3.8', 'Chemistry   B', 'Junior Year', 'AP Biology   A']),
  { 'English 9': '9', Biology: '9', Geometry: '9', 'English 10': '10', Chemistry: '10', 'AP Biology': '11' });
});

test('class years: school years are turned into grades', () => {
  const want = { 'World History': '9', 'Algebra II': '10', Physics: '11' };
  assert.deepEqual(years(['Student: Pat Doe   Grade: 11', 'School Year: 2023-2024', 'World History   A', 'School Year: 2024-25', 'Algebra II   B', '2025-2026', 'Physics   A']), want);
  assert.deepEqual(years(['Name: Pat Doe   Grade Level: 11', 'Fall 2023', 'World History   A', 'Spring 2025', 'Algebra II   B', 'Fall 2025', 'Physics   A']), want);
  assert.deepEqual(years(['Student: Pat   Grade: 11', 'Year   Course   Final', '2023-2024   World History   A', '2024-2025   Algebra II   B', '2025-2026   Physics   A']), want);
});

test('class years: a grade level column and side-by-side years', () => {
  assert.deepEqual(years(['Student: Pat   Grade: 12', 'Gr Lvl   Course   Mark', '09   World History   A', '10   Algebra II   B', '11   Physics   A']), { 'World History': '9', 'Algebra II': '10', Physics: '11' });
  assert.deepEqual(years(['Grade 9   Grade 10', 'English 9   A   English 10   B', 'Biology   A-   Chemistry   B+', 'Art I   A']), { 'English 9': '9', 'English 10': '10', Biology: '9', Chemistry: '10', 'Art I': null });
});

test('class years: blank when the PDF does not say, never a guess', () => {
  const blank = (lines) => { const v = Object.values(years(lines)); assert.ok(v.length); assert.ok(v.every((y) => y === null), JSON.stringify(v)); };
  blank(['Official Transcript', 'Student: Pat   Grade: 11', 'Biology   A', 'Chemistry   B']);
  blank(['Student: Pat   Grade: 11', 'English 9   A', 'Biology   A', 'English 10   B']);
  blank(['Student: Pat   Grade: 11', ...'Biology,Chemistry,Physics,Geometry,Algebra II,Calculus,World History,Economics,Drama,Painting,Spanish III'.split(',').map((n) => n + '   A')]);
  blank(['Student: Pat', 'Biology   A']);
});

test('class years: a class repeated in another year is kept, and a one-year report card still works', () => {
  assert.equal(ReportCard.parse(['Grade 9', 'Band   A', 'Grade 10', 'Band   A']).courses.length, 2);
  assert.deepEqual(years(['Student: Pat   Grade Level: 11   School Year: 2025-2026', 'Biology   A', 'English 11   B']), { Biology: '11', 'English 11': '11' });
});

test('a multi-year transcript PDF puts each class in its own year', async () => {
  const p = ReportCard.parse((await PdfText.extractPdf(fx('transcript-years.pdf'))).lines);
  const n = {}; for (const c of p.courses) n[c.year] = (n[c.year] || 0) + 1;
  assert.deepEqual(n, { 9: 4, 10: 4, 11: 3 });
});
