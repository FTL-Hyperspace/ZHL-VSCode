'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { complete } = require('../../src/repentogon/completion');
const { scratch } = require('./fixtures');

test('completion', () =>
{
  const labels = text =>
  {
    const lines = text.split('\n');
    return complete(scratch, text, lines.length - 1, lines[lines.length - 1].length).map(i => i.label);
  };
  const members = labels('"55":\nvoid Entity_Bomb::');
  for (const n of ['_tearFlags', 'Explode', 'Update', '_parent', 'Free'])
  {
    assert.ok(members.includes(n), n);
  }
  assert.ok(labels('"55":\nvoid f(Entity* e<').includes('ecx'));
  assert.deepStrictEqual(labels('TypeInfo X {\n  '), ['Size', 'Synonym', 'Align']);
  const vt = labels('struct A {\n  __vtable {\n    ');
  assert.ok(vt.includes('override') && vt.includes('skip') && !vt.includes('struct'));
  const top = labels('');
  assert.ok(top.includes('struct') && top.includes('__thiscall') && top.includes('Entity_Bomb') && top.includes('uint64_t'));
  assert.deepStrictEqual(labels('"55'), []);
  assert.ok(labels('struct A depends (').includes('Vector'));
});
