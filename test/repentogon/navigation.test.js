'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { resolve } = require('../../src/repentogon/resolve');
const { docAt } = require('../../src/repentogon/docs');
const { fixture, read, scratch, at } = require('./fixtures');

test('go to definition', () =>
{
  const go = (name, word, n = 0) =>
  {
    const text = read(name);
    const p = at(text, word, n);
    const r = resolve(fixture(name), text, p.line, p.character);
    return r.location && `${path.basename(r.location.file)}:${r.location.line + 1}`;
  };
  assert.strictEqual(go('EntityBomb.zhl', 'Update'), 'Entity.zhl:18');
  assert.strictEqual(go('EntityBomb.zhl', 'Entity', 1), 'Entity.zhl:7');
  assert.strictEqual(go('EntityBomb.zhl', 'BitSet128'), 'Types.zhl:6');
  assert.strictEqual(go('Entity.zhl', '_parent'), 'Entity.zhl:22');
  assert.strictEqual(go('Entity.zhl', 'Vector'), 'Types.zhl:1');
  assert.strictEqual(go('Types.zhl', 'uint64_t'), 'ExtraTypes:1');
  assert.strictEqual(go('Types.zhl', 'lua_State'), 'ExtraTypes:5');
  const text = '"55":\nvoid Entity_Bomb::Test(Entity_Bomb* b);\n';
  const p = at(text, 'Entity_Bomb');
  assert.strictEqual(path.basename(resolve(scratch, text, p.line, p.character).location.file), 'EntityBomb.zhl');
  assert.strictEqual(resolve(scratch, 'x Entity_Bomb::_scale', 0, 18).location.line, 11);
});

test('hover', () =>
{
  const text = read('EntityBomb.zhl');
  const p = at(text, 'override');
  assert.match(docAt(fixture('EntityBomb.zhl'), text, p.line, p.character).summary, /parent vtable/);
  const u = at(text, 'Update');
  const d = docAt(fixture('EntityBomb.zhl'), text, u.line, u.character);
  assert.strictEqual(d.code, '"558bec83ec30":\nvoid Update();');
  assert.strictEqual(d.where, 'Entity.zhl:18');
  const r = at(read('Entity.zhl'), 'ecx');
  assert.match(docAt(fixture('Entity.zhl'), read('Entity.zhl'), r.line, r.character).summary, /Register/);
  assert.strictEqual(docAt(fixture('Types.zhl'), read('Types.zhl'), 10, 4).topic, '??');
  assert.strictEqual(docAt(fixture('Types.zhl'), read('Types.zhl'), 10, 3).topic, '(');
});
