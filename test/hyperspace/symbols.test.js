'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { symbols } = require('../../src/hyperspace/symbols');

const flat = list => list.map(s => [s.name, s.kind, s.detail, flat(s.children)].filter(x => !(Array.isArray(x) && !x.length)));

test('outline', () =>
{
  const src = [
    'struct Foo depends (Bar)',
    '{{',
    '}};',
    '"!c70424(????????)":',
    'vtable VTable_Foo;',
    'void Foo::destructor(Foo *this);',
    'noHook void Foo::Skip(Foo *this);',
    '[8]:',
    'override void Foo::OnLoop_cust(Foo *this);',
    '".55":',
    'reference int g_viewportW;',
    'declare void Foo::OnLoop_cust(Foo *this);',
    '".55":',
    'redirect funcMode void* Foo::copy()->{Foo::OnLoop};',
    '"#[3]":',
    'void Foo::Three(Foo *this);',
    'Vector GetRenderPosition<esi>(int a, int b);',
  ].join('\n');
  assert.deepStrictEqual(flat(symbols(src)), [
    ['Foo', 'struct', ''],
    ['VTable_Foo', 'vtable', 'vtable', [
      ['Foo::destructor', 'method', '[0]'],
      ['Foo::Skip', 'method', '[1] noHook'],
      ['Foo::OnLoop_cust', 'method', '[8] override'],
    ]],
    ['g_viewportW', 'variable', 'reference'],
    ['Foo::OnLoop_cust', 'method', 'declare'],
    ['Foo::copy', 'method', 'redirect funcMode'],
    ['Foo::Three', 'method', ''],
    ['GetRenderPosition', 'function', ''],
  ]);
  const s = symbols(src);
  assert.deepStrictEqual(s[0].range, { start: { line: 0, character: 0 }, end: { line: 2, character: 2 } });
  assert.deepStrictEqual(s[1].children[0].selectionRange, { start: { line: 5, character: 10 }, end: { line: 5, character: 20 } });
  assert.deepStrictEqual(s[2].range.start, { line: 9, character: 0 });
});
