'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../data/scholarships.js');
const { COLLEGES } = require('../data/colleges.js');

test('scholarships: every college in the list has an entry and nothing is left over', () => {
  assert.deepEqual(Object.keys(S.DATA).sort(), COLLEGES.map((c) => c.id).sort());
});
test('scholarships: entries are complete and links stay on the college site', () => {
  for (const c of COLLEGES) {
    const d = S.get(c), l = S.link(c);
    assert.ok(['need', 'few', 'merit', 'unchecked'].includes(d.type), c.id);
    assert.equal(d.type === 'merit', d.type === 'merit' && d.awards.length > 0, c.id + ' says merit but lists nothing');
    if (d.type === 'need' || d.type === 'unchecked') assert.equal(d.awards.length, 0, c.id);
    for (const [name, text, who] of d.awards) { assert.ok(name && text, c.id); assert.ok(['', 'in', 'out'].includes(who), c.id); }
    assert.equal(new URL(l.url).protocol, 'https:');
    if (d.url) assert.ok(new URL(d.url).hostname.endsWith(d.site === 'iu.edu' ? 'indiana.edu' : d.site), c.id);
    else assert.ok(decodeURIComponent(l.url).endsWith('site:' + d.site), c.id);
  }
});
test('scholarships: residency rules and colleges the student added', () => {
  assert.equal(S.applies('in', 'FL', 'FL'), 'yes'); assert.equal(S.applies('in', 'GA', 'FL'), 'no');
  assert.equal(S.applies('out', 'FL', 'FL'), 'no'); assert.equal(S.applies('out', '', 'FL'), 'unknown'); assert.equal(S.applies('', '', ''), 'yes');
  const own = { id: 'cabc', name: 'Smith & Co College' };
  assert.equal(S.get(own).type, 'unchecked'); assert.match(S.link(own).url, /Smith%20%26%20Co/);
});
