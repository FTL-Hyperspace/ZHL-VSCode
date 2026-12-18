'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const { diagnose } = require('../../src/repentogon/diagnostics');
const { dir, fixture, read, scratch } = require('./fixtures');

const messages = text => diagnose(scratch, text).map(d => `${d.range.start.line}:${d.severity === 'warning' ? 'W' : 'E'} ${d.message}`);

test('diagnostics: signatures', () =>
{
  assert.deepStrictEqual(messages('"558bec5":\nvoid f();'), ['0:E Odd number of hex digits: SigScan drops the last one']);
  assert.deepStrictEqual(messages('"5(5????????)":\nreference int* g;'), ['0:E Capture boundary inside a byte: SigScan reads it as half of a wildcard']);
  assert.deepStrictEqual(messages('"a1(????????????)":\nreference int* g;'), ['0:E reference copies the whole capture into a 4 byte pointer, this one has 6 bytes']);
  assert.deepStrictEqual(messages('"5?8bec":\nvoid f();'), ["0:W Half wildcard '5?': the whole byte matches anything"]);
});

test('diagnostics: functions', () =>
{
  assert.deepStrictEqual(messages('"55":\n__thiscall void f();'), ['1:E __thiscall on a function outside a struct']);
  assert.deepStrictEqual(messages('"55":\nstatic virtual void A::f();'), ['1:E static and virtual together']);
  assert.deepStrictEqual(messages('"55":\nstatic __thiscall void A::f();'), ['1:E __thiscall on a static function']);
  assert.deepStrictEqual(messages('"55":\ncleanup __stdcall void A::f();'), ['1:E cleanup on a __stdcall function']);
  assert.deepStrictEqual(messages('"55":\nvoid A::f(int a<ecx>, int b<ecx>);'), ['1:E Register ecx is already used by a']);
  assert.deepStrictEqual(messages('external(lua51, lua_settop) void settop(int n);'), ['0:E external function settop needs a namespace: Name::settop']);
  assert.deepStrictEqual(messages('asm DisableExitPrompt "8d45";'), ['0:E asm DisableExitPrompt is already defined with another signature (Types.zhl)']);
  assert.deepStrictEqual(messages('asm DisableExitPrompt "8d45??c745";'), ['0:W asm DisableExitPrompt is already defined (Types.zhl)']);
  assert.deepStrictEqual(messages('TypeInfo X {\n  Size 4;\n  Size 8;\n};'), ['2:E Size is given twice']);
});

test('diagnostics: structs and vtables', () =>
{
  assert.deepStrictEqual(messages('struct A {\n  Vector v : 0x0;\n};'), ['1:E Vector is a struct used by value: add it to depends (…)']);
  assert.deepStrictEqual(messages('struct A depends (Vector) {\n  Vector v : 0x0;\n  int w : 0x0;\n};'), ['2:E w has the same offset as v']);
  assert.deepStrictEqual(messages('struct A depends (Nope) : public Missing {\n  int w : 0x0;\n};'), ['0:W Dependency Nope is not defined in a .zhl file', '0:W Parent Missing is not a struct of the .zhl files']);
  assert.deepStrictEqual(messages('struct A {\n  __vtable {\n    skip;\n  };\n  __vtable {\n    skip;\n  };\n};'), ['4:E A has more than one __vtable']);
  assert.deepStrictEqual(messages('struct A : public Entity {\n  __vtable {\n    override\n    "55":\n    void Render();\n  };\n};'), ['2:E No parent vtable has Render']);
  assert.deepStrictEqual(messages('struct A : public Entity {\n  __vtable {\n    "55":\n    void Update();\n  };\n};'), ['3:E Update is in the vtable of Entity: it needs override']);
  assert.deepStrictEqual(messages('struct A : public Entity, Vector {\n  __vtable {\n    skip;\n  };\n};'), ['1:E libzhlgen has no vtable slots with more than one parent']);
  assert.deepStrictEqual(messages('struct A : public Entity_Bomb {\n  __vtable {\n    override\n    "55":\n    void Explode();\n  };\n};'), []);
});

test('fixtures have no diagnostics', () =>
{
  for (const f of fs.readdirSync(dir))
  {
    assert.deepStrictEqual(diagnose(fixture(f), read(f)), [], f);
  }
});
