'use strict';
// Hover: built-in summary plus the matching paragraph of the doc block from Global.zhl.

const fs = require('fs');
const path = require('path');
const { zhlContext } = require('./resolve');
const S = require('./syntax');

// topic: [summary, texts that find its paragraph in Global.zhl]
const TOPICS = {
  '.': ['Continue from the last match instead of the start of the scan region.', ["'.'"]],
  '!': ['Stay at the match, no seek to the next `ret`. Recommended for variables.', ["'!'"]],
  '~': ['Do not store this match as the chain position.', ["'~'"]],
  '^': ["Scan backwards: from the end of the region, or with '.' from the last match.", ["'^'"]],
  '*': ['Follow the rel32 `call`/`jmp` in the first capture, the target becomes the match.', ["'*'"]],
  '>': ['Marks the function start inside the pattern.', ["'>'"]],
  '@': ['`@address`: absolute link-time address, the ASLR slide is added. `@0` is an unknown function, `+N` sets the capture length.', ["'@'"]],
  '|': ['Alternative pattern, tried when the one before does not match.', []],
  '(': ['Capture. Variables take 4 bytes (8 hex digits), noop any length.', ['parentheses']],
  '??': ['Wildcard byte. `\\?` avoids C trigraphs in the generated code.', []],
  '#': ['`#` takes the next slot of the last vtable, `#[N]` slot N.', ['"#"']],
  '[N]': ['Continue the vtable block at slot N, then in order.', ['locate functions from a vtable']],
  vtable: ['Declares a `void**` vtable from the capture; the following functions take its slots in order.', ['locate functions from a vtable']],
  override: ['Writes this ZHL function into the current vtable slot.', ["'override'"]],
  declare: ['Declares a function in the generated header without a signature; it is implemented in Hyperspace.', ["with 'declare'"]],
  noHook: ['Binds the signature but generates no callable function.', ['nohook support']],
  cleanup: ['Caller cleans the stack (`__cdecl` style).', ['"cleanup"']],
  reference: ['Variable used like a reference: a pointer plus a macro.', ['"reference"']],
  instruction: ['Variable holds the address of the match itself, not the value there.', ['actual memory address of the match']],
  offsetVariable: ['RIP-relative variable: capture value + address after the capture.', ['"offsetvariable" tag']],
  noop: ['Overwrites the captured bytes with NOPs.', ['nop statements']],
  redirect: ['Writes a JMP at the match to the target after `->`.', ['redirect an existing']],
  funcMode: ['Redirect target is a ZHL function: `->{Class::Name}`.', ['funcmode']],
  sigMode: ['Redirect target is found by a signature: `->{".!55"}`. Moves the scanner.', ['sigmode']],
  relMode: ['Redirect target is a relative offset: `->{0xdb}`.', ['relmode']],
  depends: ['Structs this struct needs to be declared before it.', []],
  '#if': ['Conditional declarations like in C: `#if`, `#ifdef`, `#ifndef`, `#elif`, `#elifdef`, `#elifndef`, `#else`, `#endif`. Never wrap structs.', ['preprocessor code', 'conditions follow']],
  defined: ['`defined(X)` or `defined X`: 1 if the macro is defined.', ['conditions follow']],
  callconv: ['Calling convention: generates a direct call without assembly glue. Registers on arguments are ignored.', ['"calling convention"']],
};

const KEYWORDS = new Set([...S.ZHL_KEYWORDS, ...S.REDIRECT_MODES, 'depends']);
const CALLCONV = new Set(S.CALLING_CONVENTIONS);

const cache = new Map();

function globalZhl(zhlFile)
{
  const ctx = zhlContext(zhlFile);
  if (!ctx) return null;
  const dirs = [];
  if (ctx.version) dirs.push(path.join(ctx.functionsDir, ctx.platform, ctx.version));
  try
  {
    for (const v of fs.readdirSync(path.join(ctx.functionsDir, ctx.platform)).sort().reverse())
    {
      dirs.push(path.join(ctx.functionsDir, ctx.platform, v));
    }
  }
  catch
  {
    // no folder
  }
  for (const d of dirs)
  {
    const f = path.join(d, 'Global.zhl');
    if (fs.existsSync(f)) return f;
  }
  return null;
}

// Paragraphs of the first /* */ block
function paragraphs(file)
{
  let st;
  try
  {
    st = fs.statSync(file);
  }
  catch
  {
    return [];
  }
  const c = cache.get(file);
  if (c && c.mtimeMs === st.mtimeMs) return c.paras;
  const text = fs.readFileSync(file, 'utf8');
  const a = text.indexOf('/*'), b = text.indexOf('*/', a + 2);
  const paras = [];
  if (a >= 0 && b > a)
  {
    let cur = null;
    for (const raw of text.slice(a + 2, b).split(/\r?\n/))
    {
      const line = raw.replace(/\s+$/, '');
      const m = /^\s*\/\/\s?(.*)$/.exec(line);
      if (!line.trim()) cur = null;
      else if (m)
      {
        if (!cur || cur.code.length) paras.push(cur = { comment: [], code: [] });
        cur.comment.push(m[1]);
      }
      else
      {
        if (!cur) paras.push(cur = { comment: [], code: [] });
        cur.code.push(line);
      }
    }
  }
  const out = paras.filter(p => p.comment.length);
  cache.set(file, { mtimeMs: st.mtimeMs, paras: out });
  return out;
}

function find(paras, topic)
{
  for (const whole of [false, true])
  {
    for (const key of TOPICS[topic][1])
    {
      const p = paras.find(x => (whole ? x.comment.join('\n') : x.comment[0]).toLowerCase().includes(key));
      if (p) return p;
    }
  }
  return null;
}

function topicAt(line, character)
{
  const sig = /^(\s*")([^"]*)"?/.exec(line) || /(->\s*\{\s*")([^"]*)"/.exec(line);
  if (sig)
  {
    const base = sig.index + sig[1].length;
    const i = character - base;
    if (i >= 0 && i < sig[2].length)
    {
      const s = sig[2];
      const at = (topic, a, b) => ({ topic, start: base + a, end: base + b });
      for (const m of s.matchAll(/#(?:\[\d*\]?)?|@[0-9a-fA-F]*(?:\+\d*)?|\\?\?/g))
      {
        if (i >= m.index && i < m.index + m[0].length) return at(m[0][0] === '#' ? '#' : m[0][0] === '@' ? '@' : '??', m.index, m.index + m[0].length);
      }
      const ch = s[i];
      if ('.!~^*>|'.includes(ch)) return at(ch, i, i + 1);
      if (ch === '(' || ch === ')') return at('(', i, i + 1);
      return null;
    }
  }
  const slot = /^\s*\[\s*\d+\s*\]\s*:/.exec(line);
  if (slot && character < slot[0].length) return { topic: '[N]', start: 0, end: slot[0].length };
  const dir = /^\s*#\s*(?:if|ifdef|ifndef|elif|elifdef|elifndef|else|endif)\b/.exec(line);
  if (dir && character <= dir[0].length) return { topic: '#if', start: line.indexOf('#'), end: dir[0].length };
  const re = /[A-Za-z_]\w*/g;
  let m;
  while ((m = re.exec(line)))
  {
    if (character < m.index || character > m.index + m[0].length) continue;
    const before = line.slice(0, m.index);
    if ((before.match(/"/g) || []).length % 2 === 1 || before.includes('//')) return null;
    const t = { start: m.index, end: m.index + m[0].length };
    if (KEYWORDS.has(m[0])) return { topic: m[0], ...t };
    if (CALLCONV.has(m[0])) return { topic: 'callconv', ...t };
    if (m[0] === 'defined' && dir) return { topic: 'defined', ...t };
    return null;
  }
  return null;
}

function docAt(zhlFile, lineText, character)
{
  const t = topicAt(lineText, character);
  if (!t) return null;
  const file = globalZhl(zhlFile);
  const paragraph = file ? find(paragraphs(file), t.topic) : null;
  return { ...t, summary: TOPICS[t.topic][0], paragraph, file: paragraph ? file : null };
}

module.exports = { docAt, topicAt, paragraphs, globalZhl, find, TOPICS };
