'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Model = require('../lib/model.js');
const GPA = require('../lib/gpa.js');
const { COLLEGES } = require('../data/colleges.js');
const byId = (id) => COLLEGES.find((c) => c.id === id);

const strong = () => ({
  student: { state: 'TX', gpaUW: '3.95' },
  sat: [{ ebrw: '780', math: '800' }],
  courses: Array.from({ length: 10 }, (_, i) => ({ name: 'AP ' + i, level: 'AP', grade: 'A', exam: '5' })),
  activities: [
    { level: 'national', role: 'founder', years: [9, 10, 11, 12], hours: '10', weeks: '40' },
    { level: 'state', role: 'leader', years: [10, 11, 12], hours: '6', weeks: '36' },
    { level: 'regional', role: 'leader', years: [9, 10, 11, 12], hours: '5', weeks: '30' },
    { level: 'local', role: 'founder', years: [10, 11, 12], hours: '4', weeks: '40' }
  ]
});
const typical = () => ({
  student: { state: 'TX', gpaUW: '3.6' },
  sat: [{ ebrw: '640', math: '620' }],
  courses: [{ level: 'AP', grade: 'B' }, { level: 'AP', grade: 'B+' }, { level: 'Honors', grade: 'A-' }, { level: 'Regular', grade: 'B' }],
  activities: [{ level: 'school', role: 'member', years: [10, 11], hours: '2', weeks: '30' }]
});

test('GPA: letters, percents, weighting and in-progress classes', () => {
  assert.equal(GPA.toLetter('92'), 'A-');
  assert.equal(GPA.toLetter('b+'), 'B+');
  assert.equal(GPA.toLetter(''), null);
  assert.equal(GPA.toLetter('abc'), null);
  const c = GPA.compute([{ grade: 'A', level: 'AP' }, { grade: 'B', level: 'Honors' }, { grade: '', level: 'AP' }, { grade: 'F', level: 'AP' }]);
  assert.equal(c.counted, 3);
  assert.equal(c.uw, 2.33);               // (4 + 3 + 0) / 3
  assert.equal(c.w, 2.83);                // (5 + 3.5 + 0) / 3: no AP bonus on an F
});

test('SAT: superscore combines best sections; totals-only sittings work', () => {
  const s = Model.satSummary([{ ebrw: '700', math: '650' }, { ebrw: '680', math: '720' }]);
  assert.deepEqual([s.single, s.superscore, s.value], [1400, 1420, 1420]);
  assert.equal(Model.satSummary([{ total: '1310' }]).value, 1310);
  assert.equal(Model.satSummary([{ ebrw: '900', math: '700' }]).value, null, 'invalid section scores are ignored');
  assert.equal(Model.satSummary([]).value, null);
});

test('PSAT: projection only fills in when there is no SAT, and is flagged', () => {
  assert.equal(Model.psatProjection({ type: 'nmsqt', total: '1300' }).projected, 1350);
  assert.equal(Model.psatProjection({ type: 'nmsqt', total: '1600' }), null);
  assert.equal(Model.studentSat({ sat: [], psat: { type: 'nmsqt', total: '1300' } }).source, 'psat');
  assert.equal(Model.studentSat({ sat: [{ total: '1200' }], psat: { type: 'nmsqt', total: '1300' } }).source, 'sat');
});

test('chance: stronger profile always beats weaker one at the same college', () => {
  const s = Model.buildStudent(strong()), t = Model.buildStudent(typical());
  for (const c of COLLEGES) {
    const a = Model.chance(s, c), b = Model.chance(t, c);
    assert.ok(a.p >= b.p, c.name);
  }
});

test('chance: more selective colleges are never easier for the same student', () => {
  const t = Model.buildStudent(typical());
  const harvard = Model.chance(t, byId('harvard')).p;
  const umich = Model.chance(t, byId('umich')).p;
  const asu = Model.chance(t, byId('asu')).p;
  assert.ok(harvard < umich && umich < asu);
});

test('chance: nobody is a lock at highly selective schools (cap), typical student is a long shot', () => {
  const s = Model.buildStudent(strong());
  const h = Model.chance(s, byId('harvard'));
  assert.ok(h.p <= 0.15 + 4 * 0.036 + 1e-9);
  assert.ok(h.p > 0.10, 'a spectacular profile should have a real chance');
  assert.notEqual(h.category, 'safety');
  assert.equal(Model.chance(Model.buildStudent(typical()), byId('harvard')).category, 'longshot');
});

test('chance: typical student is Likely at open-admission-ish schools', () => {
  const t = Model.buildStudent(typical());
  assert.equal(Model.chance(t, byId('asu')).category, 'safety');
});

test('chance: SAT is ignored at test-blind colleges; in-state helps at publics', () => {
  const p = typical();
  const s1 = Model.buildStudent(p);
  const hi = JSON.parse(JSON.stringify(p)); hi.sat = [{ ebrw: '800', math: '800' }];
  const s2 = Model.buildStudent(hi);
  assert.equal(Model.chance(s1, byId('ucla')).p, Model.chance(s2, byId('ucla')).p);
  assert.equal(Model.chance(s1, byId('ucla')).usedSat, false);
  const ca = JSON.parse(JSON.stringify(p)); ca.student.state = 'CA';
  assert.ok(Model.chance(Model.buildStudent(ca), byId('ucsd')).p > Model.chance(s1, byId('ucsd')).p);
  const ca2 = Model.chance(Model.buildStudent(ca), byId('umich')).p, tx = Model.chance(s1, byId('umich')).p;
  assert.equal(ca2, tx, 'in-state boost applies only to the home state');
});

test('chance: needs at least some data, and confidence reflects how much was provided', () => {
  const empty = Model.buildStudent({ student: {}, sat: [], courses: [], activities: [] });
  assert.equal(Model.chance(empty, byId('umich')), null);
  const gpaOnly = Model.buildStudent({ student: { gpaUW: '3.8' }, sat: [], courses: [], activities: [] });
  assert.equal(Model.chance(gpaOnly, byId('umich')).confidence, 'low');
  assert.equal(Model.chance(Model.buildStudent(strong()), byId('umich')).confidence, 'good');
});

test('standards: strong student meets Michigan; typical student is below MIT', () => {
  assert.equal(Model.standards(Model.buildStudent(strong()), byId('umich')).overall, 'meets');
  const t = Model.standards(Model.buildStudent(typical()), byId('mit'));
  assert.equal(t.overall, 'below');
  assert.equal(t.items.find((i) => i.key === 'sat').status, 'below');
});

test('standards: status names SAT range position and handles blind/missing data', () => {
  const s = Model.buildStudent(strong());
  assert.equal(Model.standards(s, byId('umich')).items.find((i) => i.key === 'sat').status, 'above');
  assert.equal(Model.standards(s, byId('ucla')).items.find((i) => i.key === 'sat').status, 'na');
  const none = Model.buildStudent({ student: {}, sat: [], courses: [], activities: [] });
  assert.equal(Model.standards(none, byId('umich')).overall, 'unknown');
});

test('rank: sorted by chance, with a category for every result', () => {
  const r = Model.rank(Model.buildStudent(typical()), COLLEGES);
  assert.equal(r.length, COLLEGES.length);
  for (let i = 1; i < r.length; i++) assert.ok(r[i - 1].chance.p >= r[i].chance.p);
  assert.ok(r.every((x) => ['safety', 'target', 'reach', 'longshot'].includes(x.chance.category)));
});

test('dataset sanity: ranges are ordered and values plausible', () => {
  const ids = new Set();
  for (const c of COLLEGES) {
    assert.ok(!ids.has(c.id), 'duplicate ' + c.id); ids.add(c.id);
    assert.ok(c.accept > 0 && c.accept < 1, c.name);
    assert.ok(c.gpa >= 3 && c.gpa <= 4, c.name);
    if (c.blind) assert.equal(c.sat25, null);
    else { assert.ok(c.sat25 >= 800 && c.sat75 <= 1600 && c.sat25 < c.sat75, c.name); }
  }
  assert.ok(COLLEGES.length >= 70);
});

test('standards: academics decide; weak activities only soften a "meets" to "close"', () => {
  const base = strong();
  const noEc = Model.buildStudent(Object.assign({}, base, { activities: [{ level: 'school', role: 'member', years: [11], hours: '1', weeks: '10' }] }));
  const r = Model.standards(noEc, byId('umich'));
  assert.equal(r.items.find((i) => i.key === 'ec').status, 'below');
  assert.equal(r.overall, 'close');
  // a student whose academics are right at Michigan's level is "within reach", not "below", despite light activities
  const mid = Model.buildStudent({ student: { gpaUW: '3.85' }, sat: [{ ebrw: '750', math: '770' }], courses: Array(6).fill({ level: 'AP', grade: 'A' }), activities: [{ level: 'school', role: 'member', years: [11], hours: '1', weeks: '10' }] });
  assert.notEqual(Model.standards(mid, byId('umich')).overall, 'below');
});
