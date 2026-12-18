'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { docAt, topicAt } = require('../../src/hyperspace/docs');
const { resolveDefinition, wordAt, zhlContext } = require('../../src/hyperspace/resolve');

const repo = path.join(__dirname, '..', 'fixtures', 'hyperspace');
const version = path.join(repo, 'libzhlgen', 'test', 'functions', 'ELF_amd64', '1.6.13');
const foo = path.join(version, 'Foo.zhl');
const rel = f => path.relative(repo, f);

test('hover topics', () =>
{
  const line = '".!~^*e8(????????)>55|#[3]@0":';
  const at = ch => topicAt(line, line.indexOf(ch)).topic;
  for (const c of ['.', '!', '~', '^', '*', '>', '|'])
  {
    assert.strictEqual(at(c), c);
  }
  assert.strictEqual(at('('), '(');
  assert.strictEqual(at('??'), '??');
  assert.strictEqual(topicAt(line, line.indexOf('3')).topic, '#');
  assert.strictEqual(topicAt(line, line.indexOf('e8')), null);
  assert.strictEqual(topicAt('[8]:', 1).topic, '[N]');
  assert.strictEqual(topicAt('#elifndef X', 3).topic, '#if');
  assert.strictEqual(topicAt('#if defined(X)', 6).topic, 'defined');
  { const r = 'redirect sigMode void* A::b()->{".!55"};'; assert.strictEqual(topicAt(r, r.indexOf('!')).topic, '!'); }
  assert.strictEqual(topicAt('noHook __amd64 void f();', 9).topic, 'callconv');
  assert.strictEqual(topicAt('void f(); // noHook', 15), null);
});

test('hover documentation from Global.zhl', () =>
{
  const cases = {
    '.': "add a '.'", '!': "Adding '!'", '~': "Adding '~'", '^': "with the use of '^'", '*': "via '*'", '>': "A '>'", '@': "Use '@'",
    '(': 'parentheses', '#': 'Outside a vtable block', vtable: 'locate functions from a vtable', override: "'override' keyword",
    declare: "With 'declare'", noHook: 'noHook support', cleanup: '"cleanup" keyword', reference: 'keyword "reference"',
    instruction: 'actual memory address', offsetVariable: '"offsetVariable" tag', noop: 'NOP statements', redirect: 'redirect an existing',
    funcMode: 'funcMode:', sigMode: 'sigMode:', relMode: 'relMode:', '#if': 'preprocessor code', defined: 'Conditions follow',
    callconv: 'tweaked to pass',
  };
  const { TOPICS, find, paragraphs } = require('../../src/hyperspace/docs');
  const paras = paragraphs(path.join(version, 'Global.zhl'));
  for (const [topic, text] of Object.entries(cases))
  {
    const p = find(paras, topic);
    assert.ok(p && p.comment.join('\n').includes(text), `${topic}: ${p && p.comment[0]}`);
  }
  for (const t of Object.keys(TOPICS))
  {
    assert.ok(TOPICS[t][0], t);
  }
  const d = docAt(foo, 'override void Foo::OnLoop_cust(Foo *this);', 2);
  assert.match(d.summary, /vtable slot/);
  assert.strictEqual(rel(d.file), 'libzhlgen/test/functions/ELF_amd64/1.6.13/Global.zhl');
  // outside a checkout: summary only
  const o = docAt('/tmp/x.zhl', 'noop void* N;', 1);
  assert.ok(o.summary && !o.paragraph);
});

test('word under the cursor', () =>
{
  assert.strictEqual(zhlContext(foo).platform, 'ELF_amd64');
  assert.strictEqual(zhlContext(foo).version, '1.6.13');
  assert.strictEqual(zhlContext('/tmp/x.zhl'), null);
  const line = 'cleanup __amd64 void Foo::OnLoop(Foo *this, int speed);';
  assert.deepStrictEqual(wordAt(line, line.indexOf('OnLoop')).qualifier, 'Foo');
  assert.strictEqual(wordAt(line, line.indexOf('speed')).isParam, true);
  assert.strictEqual(wordAt(line, 2), null);
  assert.strictEqual(wordAt('"5589e5":', 3), null);
  assert.strictEqual(wordAt('#ifdef STEAM', 8), null);
});

test('go to definition', () =>
{
  const go = (line, word, n = 0) =>
  {
    let i = -1;
    for (let k = 0; k <= n; k++)
    {
      i = line.indexOf(word, i + 1);
    }
    const { location } = resolveDefinition(foo, line, i, 99);
    return location && `${rel(location.file)}:${location.line}:${location.character}`;
  };
  const decl = 'cleanup __amd64 void Foo::OnLoop(Foo *this, int speed);';
  assert.strictEqual(go(decl, 'OnLoop'), 'generated/FTLGameELF64.h:4:17');
  assert.strictEqual(go(decl, 'Foo'), 'generated/FTLGameELF64.h:2:7');
  assert.strictEqual(go('struct Foo depends (Bar)', 'Bar'), 'libzhlgen/test/functions/ELF_amd64/FTLGameStripped.h:0:7');
  assert.strictEqual(go('reference int *Global_Speed;', 'Global_Speed'), 'generated/FTLGameELF64.h:8:23');
  // only declared in a .zhl file
  assert.strictEqual(go('override void Foo::OnLoop_cust(Foo *this);', 'OnLoop_cust'), 'libzhlgen/test/functions/ELF_amd64/1.6.13/Foo.zhl:7:18');
  assert.strictEqual(go('redirect funcMode void* Foo::copy()->{Foo::OnLoop_cust};', 'OnLoop_cust'), 'libzhlgen/test/functions/ELF_amd64/1.6.13/Foo.zhl:7:18');
  assert.strictEqual(go(decl, 'speed'), null);
});
