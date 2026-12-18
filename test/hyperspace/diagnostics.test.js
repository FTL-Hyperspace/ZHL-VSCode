'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { diagnose } = require('../../src/hyperspace/diagnostics');
const { checkSignature } = require('../../src/hyperspace/signature');
const ppexpr = require('../../src/hyperspace/ppexpr');

const messages = text => diagnose(text).map(d => `${d.range.start.line}:${d.range.start.character} ${d.message}`);

test('valid signatures', () =>
{
  for (const sig of ['', '.!8b0d(????????)', '~*e8(????????)', '^8b44', 'c36690>578d', '@10000b978', '@100190f7c+4', '@0', '#', '#[12]', '!f30f(???????\\?)', '8b81|.8b91c8', '.5589|@1234', 'a?f?'])
  {
    assert.deepStrictEqual(checkSignature(sig), [], sig);
  }
});

test('signature errors', () =>
{
  const msg = sig => checkSignature(sig).map(e => `${e.start}-${e.end} ${e.message}`);
  assert.match(msg('.f3c')[0], /^3-4 Odd number/);
  assert.match(msg('55(8b(00))')[0], /nested/);
  assert.match(msg('55)')[0], /without '\('/);
  assert.match(msg('55(8b')[0], /not closed/);
  assert.match(msg('5(5')[0], /splits a byte/);
  assert.match(msg('55@12')[0], /only allowed at the start/);
  assert.match(msg('@12x')[0], /Nothing may follow/);
  assert.match(msg('@')[0], /needs a hex address/);
  assert.match(msg('#[x]')[0], /slot number/);
  assert.match(msg('55 8b')[0], /Whitespace/);
  assert.match(msg('NULL')[0], /'N' is not part/);
  assert.strictEqual(checkSignature('55()')[0].severity, 'warning');
});

test('#if expressions', () =>
{
  for (const e of ['defined(A)', 'defined A', 'A >= 10613 && !B', '(A << 2) + 1 != 0x1f ? 1 : 0', '0b101 | 07', '1u'])
  {
    assert.strictEqual(ppexpr.check(e), null, e);
  }
  assert.match(ppexpr.check(''), /empty/);
  assert.match(ppexpr.check('A &&'), /unexpected end/);
  assert.match(ppexpr.check('(A'), /expected '\)'/);
  assert.match(ppexpr.check('A B'), /unexpected 'B'/);
  assert.match(ppexpr.check('08'), /bad number/);
  assert.match(ppexpr.check('defined(1)'), /needs a name/);
  assert.match(ppexpr.check('A $ B'), /unexpected '\$'/);
});

test('preprocessor structure', () =>
{
  assert.deepStrictEqual(messages('#ifdef A\n#elifdef B\n#elifndef C\n#else\n#endif\n'), []);
  assert.deepStrictEqual(messages('#if defined(A) || V >= 10613 // c\n#endif'), []);
  assert.deepStrictEqual(messages('#endif'), ['0:0 #endif without #if']);
  assert.deepStrictEqual(messages('#else'), ['0:0 #else without #if']);
  assert.deepStrictEqual(messages('#ifdef A\n#else\n#elif B\n#endif'), ['2:0 #elif after #else']);
  assert.deepStrictEqual(messages('#ifdef A\n#else\n#else\n#endif'), ['2:0 Second #else']);
  assert.deepStrictEqual(messages('#ifdef A'), ['0:0 #ifdef without #endif']);
  assert.deepStrictEqual(messages('#ifdef A B\n#endif'), ['0:7 #ifdef needs one macro name']);
  assert.deepStrictEqual(messages('#if A &&\n#endif'), ['0:4 #if: unexpected end']);
  assert.match(messages('#define A')[0], /not supported/);
  assert.match(messages('#ifdef A\nstruct X {{\n}};\n#endif')[0], /must not be inside #if/);
  // directives inside {{ }} and comments belong to C++
  assert.deepStrictEqual(messages('struct X\n{{\n\t#include <a>\n}};\n/*\n#endif\n*/'), []);
});

test('signature lines', () =>
{
  assert.deepStrictEqual(messages('"55":\nvoid f();'), []);
  assert.deepStrictEqual(messages('"55"\nvoid f();'), ['0:3 Signature is missing its \':\'']);
  assert.deepStrictEqual(messages('"55":\n"56":\nvoid f();'), ['0:0 Signature without a declaration']);
  assert.deepStrictEqual(messages('"55":'), ['0:0 Signature without a declaration']);
  assert.deepStrictEqual(messages('".f3c":\nvoid f();'), ['0:4 Odd number of hex digits: the scanner ignores the last one']);
  assert.deepStrictEqual(messages('"55": void f();'), []);
});

test('declarations', () =>
{
  assert.deepStrictEqual(messages('void f()\n"55":\nvoid g();'), ["0:7 Missing ';'"]);
  assert.deepStrictEqual(messages('declare void Foo::A(Foo *this);'), []);
  assert.match(messages('"55":\ndeclare void Foo::A(Foo *this);')[0], /declared function has no signature/);
  assert.match(messages('override void Foo::A(Foo *this);')[0], /not after a vtable/);
  assert.match(messages('[8]:\nvoid Foo::A(Foo *this);')[0], /\[8\]: is not after a vtable/);
  const vt = '"!c70424(????????)":\nvtable VTable_Bar;\nvoid Foo::A(Foo *this);\n[8]:\noverride void Foo::B(Foo *this);\n"#":\nvoid Foo::C(Foo *this);\n';
  assert.deepStrictEqual(messages(vt), []);
  assert.match(messages(vt + '"55":\nvoid f();\n[2]:\nvoid g();')[0], /\[2\]: is not after a vtable/);
});

test('redirect', () =>
{
  assert.deepStrictEqual(messages('".55":\nredirect funcMode void* A::b()->{A::c};'), []);
  assert.deepStrictEqual(messages('".55":\nredirect sigMode void* A::b()->{".!55"};'), []);
  assert.deepStrictEqual(messages('".55":\nredirect relMode void* A::b()->{0xdb};'), []);
  assert.match(messages('".55":\nredirect void* A::b()->{A::c};')[0], /needs funcMode, sigMode or relMode/);
  assert.match(messages('".55":\nredirect funcMode void* A::b();')[0], /no ->\{target\}/);
  assert.match(messages('".55":\nredirect sigMode void* A::b()->{A::c};')[0], /quoted signature/);
  assert.match(messages('".55":\nredirect sigMode void* A::b()->{".5"};')[0], /Odd number/);
  assert.match(messages('".55":\nredirect relMode void* A::b()->{A::c};')[0], /needs a number/);
  assert.match(messages('".55":\nredirect funcMode void* A::b()->{0xdb};')[0], /function name/);
  assert.match(messages('".55":\nvoid* A::b()->{A::c};')[0], /only used by redirect/);
});

test('noop', () =>
{
  assert.deepStrictEqual(messages('"!39d07d0b(c684)":\nnoop void* N;'), []);
  assert.deepStrictEqual(messages('"@100190f7c+4":\nnoop void* N;'), []);
  assert.match(messages('"!39d07d0b":\nnoop void* N;')[0], /needs a capture/);
});
