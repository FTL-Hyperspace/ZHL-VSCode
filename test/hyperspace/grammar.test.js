'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { tokenize } = require('../tokenize');

// scopes of the n-th token with this text on the line
async function scopes(source, line, text, n = 0)
{
  const lines = await tokenize(source);
  const hits = lines[line].filter(t => t.text === text);
  assert.ok(hits[n], `no token ${JSON.stringify(text)} #${n} on line ${line}: ${JSON.stringify(lines[line].map(t => t.text))}`);
  return hits[n].scopes;
}
async function expect(source, line, text, scope, n = 0)
{
  const s = await scopes(source, line, text, n);
  assert.ok(s.some(x => x === scope || x.startsWith(scope + ' ')), `${JSON.stringify(text)}: expected ${scope}, got ${s.join(' | ')}`);
}
async function invalid(source, line)
{
  return (await tokenize(source))[line].filter(t => t.scopes.some(s => s.startsWith('invalid'))).map(t => t.text);
}

test('signature modifiers', async () =>
{
  const src = '".!~^*e8(????????)>55|.c3":';
  await expect(src, 0, '.', 'constant.other.placeholder.chain.zhl');
  await expect(src, 0, '!', 'constant.other.placeholder.no-ret-seek.zhl');
  await expect(src, 0, '~', 'constant.other.placeholder.keep-chain.zhl');
  await expect(src, 0, '^', 'constant.other.placeholder.backward.zhl');
  await expect(src, 0, '*', 'constant.other.placeholder.follow-rel32.zhl');
  await expect(src, 0, '>', 'constant.other.placeholder.start-offset.zhl');
  await expect(src, 0, '|', 'keyword.operator.alternative.zhl');
  await expect(src, 0, '(', 'constant.other.placeholder.capture.begin.zhl');
  await expect(src, 0, ')', 'constant.other.placeholder.capture.end.zhl');
  await expect(src, 0, 'e8', 'string.quoted.double.hex.zhl');
  await expect(src, 0, '??', 'constant.character.escape.wildcard.zhl');
  await expect(src, 0, ':', 'punctuation.separator.signature.zhl');
  assert.deepStrictEqual(await invalid(src, 0), []);
});

test('wildcards: ??, \\? and half wildcards', async () =>
{
  const src = '"!f30f(???????\\?)a?":';
  await expect(src, 0, '?\\?', 'constant.character.escape.wildcard.zhl');
  await expect(src, 0, 'a?', 'constant.character.escape.wildcard.zhl');
  assert.deepStrictEqual(await invalid(src, 0), []);
});

test('absolute address', async () =>
{
  await expect('"@100190f7c+4":', 0, '@', 'constant.other.placeholder.address.zhl');
  await expect('"@100190f7c+4":', 0, '100190f7c', 'constant.numeric.hex.address.zhl');
  await expect('"@100190f7c+4":', 0, '4', 'constant.numeric.decimal.address.length.zhl');
  await expect('"@0":', 0, '0', 'constant.numeric.hex.address.zhl');
  await expect('".5589|@1234":', 0, '1234', 'constant.numeric.hex.address.zhl');
  assert.deepStrictEqual(await invalid('"55@12":', 0), ['@']);
  assert.deepStrictEqual(await invalid('"@12x":', 0), ['x']);
});

test('vtable slots', async () =>
{
  await expect('"#[12]":', 0, '12', 'constant.numeric.decimal.vtable.zhl');
  await expect('"#":', 0, '#', 'constant.other.placeholder.vtable.zhl');
  await expect('[8]:\t// slot', 0, '8', 'constant.numeric.decimal.vtable-index.zhl');
  await expect('[ 8 ] :', 0, '8', 'constant.numeric.decimal.vtable-index.zhl');
});

test('signature errors', async () =>
{
  assert.deepStrictEqual(await invalid('".f3c":', 0), ['c']);
  assert.deepStrictEqual(await invalid('"55 8b":', 0), [' ']);
  assert.deepStrictEqual(await invalid('"55(8b(":', 0), ['(']);
  assert.deepStrictEqual(await invalid('"NULL":', 0).then(x => x.length > 0), true);
});

test('declaration keywords', async () =>
{
  const src = [
    'declare virtual void Foo::OnExit_cust(Foo *this);',
    'override void Foo::OnLoop_cust(Foo *this);',
    'noHook __amd64 void DO_NOT_HOOK();',
    'static cleanup __thiscall int Foo::Bar(Foo *this);',
    'reference int g_viewportW;',
    'instruction uintptr_t Global__NOP__Ship_OnInit_0;',
    'offsetVariable GL_Color *Global_COLOR_GREEN;',
    'noop void* Global__Ship_OnInit;',
    'offsetVariable vtable VTable_Foo;',
  ].join('\n');
  for (const [line, word] of [[0, 'declare'], [0, 'virtual'], [1, 'override'], [2, 'noHook'], [3, 'static'], [3, 'cleanup'], [4, 'reference'], [5, 'instruction'], [6, 'offsetVariable'], [7, 'noop'], [8, 'vtable']])
  {
    await expect(src, line, word, 'storage.modifier.zhl');
  }
  await expect(src, 2, '__amd64', 'storage.modifier.calling-convention.zhl');
  await expect(src, 3, '__thiscall', 'storage.modifier.calling-convention.zhl');
  await expect(src, 8, 'VTable_Foo', 'variable.other.vtable.zhl');
  await expect(src, 4, 'g_viewportW', 'variable.other.zhl');
});

test('all calling conventions', async () =>
{
  for (const cc of ['__amd64', '__thiscall', '__cdecl', '__stdcall', '__fastcall', '__regparm1', '__regparm2', '__regparm3', '__vectorcall'])
  {
    await expect(`${cc} void f();`, 0, cc, 'storage.modifier.calling-convention.zhl');
  }
});

test('functions, parameters and registers', async () =>
{
  const src = [
    'int SomeFunction(int a<ecx>, int b, int c<edx>);',
    'Vector GetRenderPosition<esi>(int a, int b);',
    'cleanup int SomeFunction2(int a, int b, int c = 4);',
    'static cleanup __amd64 std::vector<std::string> *BlueprintManager::ProcessStringList(rapidxml::xml_node<char> *node);',
    'void f(Foo *, Bar);',
    'cleanup __amd64 std::string TextLibrary::FormatText<std::string, int>(TextLibrary *this, int a);',
    'void Msg(const std::string &txt);',
  ].join('\n');
  await expect(src, 0, 'SomeFunction', 'entity.name.function.zhl');
  await expect(src, 0, 'a', 'variable.parameter.zhl');
  await expect(src, 0, 'ecx', 'variable.language.register.zhl');
  await expect(src, 1, 'esi', 'variable.language.register.zhl');
  await expect(src, 1, 'GetRenderPosition', 'entity.name.function.zhl');
  await expect(src, 2, '4', 'constant.numeric.decimal.zhl');
  await expect(src, 3, 'ProcessStringList', 'entity.name.function.zhl');
  await expect(src, 3, 'BlueprintManager', 'entity.name.scope-resolution.zhl');
  await expect(src, 3, 'node', 'variable.parameter.zhl');
  await expect(src, 4, 'Bar', 'entity.name.type.zhl');
  await expect(src, 5, 'FormatText', 'entity.name.function.zhl');
  await expect(src, 5, 'this', 'variable.language.this.zhl');
  await expect(src, 6, 'txt', 'variable.parameter.zhl');
  await expect(src, 6, 'const', 'storage.modifier.zhl');
});

test('redirect', async () =>
{
  const src = [
    'redirect funcMode void* Button::constructorAbiCopy()->{Button::constructor};',
    'redirect sigMode void* Button::constructorAbiCopy()->{".!55"};',
    'redirect relMode void* Button::constructorAbiCopy()->{0xdb};',
  ].join('\n');
  await expect(src, 0, 'redirect', 'storage.modifier.zhl');
  await expect(src, 0, 'funcMode', 'storage.modifier.redirect-mode.zhl');
  await expect(src, 1, 'sigMode', 'storage.modifier.redirect-mode.zhl');
  await expect(src, 2, 'relMode', 'storage.modifier.redirect-mode.zhl');
  await expect(src, 0, 'constructor', 'entity.name.function.zhl');
  await expect(src, 0, '->', 'keyword.operator.arrow.zhl');
  await expect(src, 1, '!', 'constant.other.placeholder.no-ret-seek.zhl');
  await expect(src, 1, '55', 'string.quoted.double.hex.zhl');
  await expect(src, 2, '0xdb', 'constant.numeric.hex.zhl');
});

test('preprocessor', async () =>
{
  const src = [
    '#if defined(STEAM_1_6_13_BUILD) || FTL_VERSION_NUM >= 0x10613 // c',
    '#elifdef X',
    '#elifndef Y',
    '#else',
    '#endif',
    '  #  ifdef Z',
    '#define W',
    '#if (A << 2) + 1 != B ? 1 : 0',
  ].join('\n');
  for (const [l, d] of [[0, 'if'], [1, 'elifdef'], [2, 'elifndef'], [3, 'else'], [4, 'endif'], [5, '  ifdef']])
  {
    await expect(src, l, d, 'keyword.control.directive.conditional.zhl');
  }
  await expect(src, 0, 'defined', 'keyword.other.defined.zhl');
  await expect(src, 0, 'STEAM_1_6_13_BUILD', 'entity.name.function.preprocessor.zhl');
  await expect(src, 0, '||', 'keyword.operator.logical.zhl');
  await expect(src, 0, '>=', 'keyword.operator.comparison.zhl');
  await expect(src, 0, '0x10613', 'constant.numeric.zhl');
  await expect(src, 0, '//', 'comment.line.double-slash.zhl');
  await expect(src, 6, '#define', 'invalid.illegal.directive.zhl');
  await expect(src, 7, '<<', 'keyword.operator.bitwise.shift.zhl');
  await expect(src, 7, '?', 'keyword.operator.ternary.zhl');
});

test('struct blocks with embedded C++', async () =>
{
  const src = [
    'struct ShipManager depends (ShipGraph,',
    '\tGlobals::Ellipse)',
    '{{',
    '\t#include <vector>',
    '}};',
    'struct Pointf {{ float x; }};',
    '"5589":',
  ].join('\n');
  await expect(src, 0, 'struct', 'storage.type.struct.zhl');
  await expect(src, 0, 'ShipManager', 'entity.name.type.struct.zhl');
  await expect(src, 0, 'depends', 'storage.modifier.depends.zhl');
  await expect(src, 1, 'Ellipse', 'entity.name.type.zhl');
  await expect(src, 2, '{{', 'punctuation.section.block.begin.zhl');
  await expect(src, 3, '\t#include <vector>', 'meta.embedded.block.cpp');
  await expect(src, 4, '}}', 'punctuation.section.block.end.zhl');
  await expect(src, 5, ' float x; ', 'meta.embedded.block.cpp');
  await expect(src, 6, '55', 'string.quoted.double.hex.zhl');
});

test('comments', async () =>
{
  const src = '/* "55": */\n"55": // x\n';
  await expect(src, 0, ' "55": ', 'comment.block.zhl');
  await expect(src, 1, ' x', 'comment.line.double-slash.zhl');
});
