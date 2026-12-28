'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('../lib/activities.js');

test('recognition and leadership outweigh mere membership', () => {
  const member = { level: 'school', role: 'member', years: [11], hours: '2', weeks: '30' };
  const founder = { level: 'state', role: 'founder', years: [9, 10, 11, 12], hours: '6', weeks: '36' };
  assert.ok(A.score(founder) > A.score(member) * 3);
  assert.ok(A.score(founder) <= 15);
});

test('index is 0 with nothing, rises with strength, and stays under 100', () => {
  assert.equal(A.summarize([]).index, 0);
  assert.equal(A.summarize([]).tier, 'None yet');
  const many = Array.from({ length: 30 }, () => ({ level: 'national', role: 'founder', years: [9, 10, 11, 12], hours: '10', weeks: '40' }));
  const s = A.summarize(many);
  assert.ok(s.index > 90 && s.index <= 100);
  assert.equal(s.tier, 'Exceptional');
});

test('only the top 10 activities are scored', () => {
  const one = { level: 'regional', role: 'leader', years: [10, 11], hours: '4', weeks: '30' };
  assert.equal(A.summarize(Array(10).fill(one)).total, A.summarize(Array(25).fill(one)).total);
});
