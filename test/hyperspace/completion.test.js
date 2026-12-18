'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { complete, headerIndex } = require('../../src/hyperspace/completion');

const foo = path.join(__dirname, '..', 'fixtures', 'hyperspace', 'libzhlgen', 'test', 'functions', 'ELF_amd64', '1.6.13', 'Other.zhl');
const at = (line, file = foo) => complete(file, `// x\n${line}`, 1, line.length);
const labels = (line, file) => at(line, file).map(i => i.label);

test('header index', () =>
{
  const h = headerIndex('struct A\n{\n\tstruct B\n\t{\n\t\tint x;\n\t};\n\tLIBZHL_API void Run(int a);\n\tint count;\n\tstd::vector<int> list[4];\n\tif (x) return;\n};\nstruct C;\n');
  assert.deepStrictEqual(h.get('A').map(m => `${m.kind}:${m.name}`), ['struct:B', 'method:Run', 'field:count', 'field:list']);
  assert.deepStrictEqual(h.get('B').map(m => m.name), ['x']);
  assert.ok(!h.get('C') || !h.get('C').length);
});

test('members after Class::', () =>
{
  const l = labels('void Foo::');
  for (const n of ['OnLoop', 'extra', 'OnLoop_cust', 'copy'])
  {
    assert.ok(l.includes(n), n);
  }
  assert.ok(!l.includes('value'));
  assert.ok(labels('void Bar::').includes('value'));
});

test('keywords and types', () =>
{
  const l = labels('');
  for (const n of ['declare', 'override', 'offsetVariable', '__amd64', '__regparm3', 'virtual', 'void', 'Foo', 'Bar'])
  {
    assert.ok(l.includes(n), n);
  }
  const p = labels('void Foo::f(');
  assert.ok(p.includes('int') && p.includes('Bar') && !p.includes('noHook'));
  assert.ok(['Bar', 'Foo'].every(n => labels('struct X depends (').includes(n)));
  assert.match(at('').find(i => i.label === 'noop').documentation, /NOPs/);
});

test('redirect', () =>
{
  assert.deepStrictEqual(labels('redirect '), ['funcMode', 'sigMode', 'relMode']);
  assert.ok(labels('redirect funcMode void* Foo::copy()->{').includes('Foo::OnLoop'));
  assert.deepStrictEqual(labels('redirect funcMode void* Foo::copy()->{Foo::').sort(), ['OnLoop', 'OnLoop_cust', 'copy']);
});

test('registers', () =>
{
  assert.ok(labels('int f(int a<').includes('rdi'));
  assert.ok(labels('Vector f<').includes('rax'));
  assert.ok(labels('int f(int a<', '/tmp/x.zhl').includes('ecx'));
  assert.ok(!labels('std::vector<').includes('rax'));
  assert.ok(!labels('cleanup vector<').includes('rax'));
});

test('directives and macros', () =>
{
  assert.ok(labels('#').includes('elifdef'));
  assert.ok(labels('#ifdef ').includes('STEAM_1_6_13_BUILD'));
  assert.ok(labels('#if ').includes('defined'));
  assert.ok(labels('#if ').includes('FTL_VERSION_NUM'));
});

test('nothing inside signatures and comments', () =>
{
  assert.deepStrictEqual(at('".!55'), []);
  assert.deepStrictEqual(at('void f(); // Foo::'), []);
  assert.deepStrictEqual(at('redirect sigMode void* A::b()->{".55'), []);
});
