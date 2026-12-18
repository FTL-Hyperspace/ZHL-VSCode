'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const { parse } = require('../../src/repentogon/parse');
const { dir, read } = require('./fixtures');

test('parser accepts the fixtures', () =>
{
  for (const f of fs.readdirSync(dir))
  {
    assert.deepStrictEqual(parse(read(f)).errors, [], f);
  }
});

test('parser follows ZHLParser.g4', () =>
{
  const first = text => (parse(text).errors[0] || {}).message;
  assert.strictEqual(first('"558bec":\n__thiscall void Foo::constructor();'), undefined);
  assert.match(first('"558bec" :\nvoid f();'), /':' right after the closing quote/);
  assert.match(first('"55(8bec)":\nvoid f();'), /Expected reference: a signature with a \(capture\)/);
  assert.match(first('"558bec":\nreference int g;'), /Expected a type/);
  assert.match(first('void f();'), /signature before|function pointer/);
  assert.match(first('"558bec":\nvoid f(int);'), /Expected a name, found '\)'/);
  assert.match(first('"558bec":\nvoid f(int a<r8>);'), /Expected a register/);
  assert.match(first('struct A {\n  int x;\n};'), /Expected ':' and the offset/);
  assert.match(first('struct A {\n  override "55":\n  void f();\n};'), /belong inside __vtable/);
  assert.match(first('struct A {\n  __vtable {\n    "55":\n    __thiscall void f();\n  };\n};'), /no calling convention inside a struct/);
  assert.match(first('#include <x>'), /Expected a signature, struct/);
  const two = parse('"55":\nvoid f(;\n"55":\nvoid g();\nstruct B {\n  int y : 0x0\n};\n');
  assert.strictEqual(two.errors.length, 2);
  assert.deepStrictEqual(two.items.map(i => i.kind), ['function', 'struct']);
});
