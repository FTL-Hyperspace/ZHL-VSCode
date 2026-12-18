'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { symbols } = require('../../src/repentogon/symbols');
const { fixture, read } = require('./fixtures');

test('outline with vtable slots', () =>
{
  const flat = s => [s.name, s.detail, s.children.map(flat)];
  const entity = symbols(fixture('Entity.zhl'), read('Entity.zhl'));
  assert.deepStrictEqual(entity.map(s => [s.name, s.kind]), [['Entity::Remove', 'method'], ['Entity::ForceCollide', 'method'], ['Entity', 'struct']]);
  assert.deepStrictEqual(flat(entity[2]), ['Entity', 'size 0x410', [
    ['__vtable', '', [['Free', '[0] void', []], ['skip', '[1]', []], ['Update', '[2] void', []]]],
    ['_position', 'Vector : 0x294', []],
    ['_parent', 'Entity* : 0x3bc', []],
  ]]);
  const bomb = symbols(fixture('EntityBomb.zhl'), read('EntityBomb.zhl'))[0];
  assert.strictEqual(bomb.detail, ': Entity size 0x9d8');
  assert.deepStrictEqual(bomb.children[0].children.map(c => [c.name, c.detail]), [['Update', '[2] override void'], ['Explode', '[3] void']]);
  const types = symbols(fixture('Types.zhl'), read('Types.zhl'));
  assert.deepStrictEqual(types.map(s => [s.name, s.kind]), [['Vector', 'struct'], ['BitSet128', 'struct'], ['g_WindowSizeX', 'variable'], ['DisableExitPrompt', 'constant'], ['lua::gettop', 'method'], ['vector_int', 'type']]);
});
