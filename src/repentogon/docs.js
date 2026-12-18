'use strict';
// Hover: summary of the REPENTOGON keywords, else the declaration of the name.

const fs = require('fs');
const path = require('path');
const S = require('./syntax');
const { resolve } = require('./resolve');
const { wordUnder } = require('../text');

// topic: [No docs file like for HS]
const TOPICS = {
  '.': 'Continue from the last match (after the `ret` of its function) instead of the start of the module.',
  '(': 'Capture. References take 4 bytes (8 hex digits).',
  '??': 'Wildcard byte. A single `?` makes the whole byte a wildcard.',
  struct: 'Declares a struct: `struct Name depends (A, B) : Parent { fields, signatures, __vtable, {{ C++ }} } : size;`.',
  depends: 'Structs this struct needs to be declared before it, required for every struct used by value in a field.',
  __vtable: 'Declares the vtable of the struct; the following functions take its slots in order, after the slots of the parent.',
  skip: 'Takes the next slot of the vtable without a function.',
  pure: 'Takes the next slot of the vtable with a pure virtual function, without a signature.',
  override: 'Writes this ZHL function into the slot of the same function in the parent vtable.',
  reference: 'Variable used like a reference: a pointer read from the first capture, plus a macro.',
  external: 'Declares a function exported by a DLL: `external(Dll, Name)`. Needs a namespace: `Ns::Func`.',
  asm: 'Declares a named address for ASMPatcher from the signature: `asm Name "signature";`.',
  typedef: 'Declares a type alias, usually for template types: `typedef std::vector<int> vector_int;`.',
  TypeInfo: 'Declares the size, alignment or synonym of a type that is not a struct of the .zhl files.',
  Size: 'Size of the type in bytes.',
  Synonym: 'The type is the same as this one.',
  Align: 'Alignment of the type in bytes.',
  cleanup: 'Caller cleans the stack (`__cdecl` style). Not with another calling convention.',
  static: 'Function without `this`, in the namespace of the struct.',
  virtual: 'Virtual method.',
  debug: 'Declares the function only when `DEBUG` is defined.',
  nohook: 'Binds the signature but generates no hook: the function can be called, not hooked.',
  __declspec: 'Qualifier word of the ZHL lexer.',
  __thiscall: 'Calling convention: `this` in ecx, the callee cleans the stack. Only for methods.',
  __cdecl: 'Calling convention: arguments on the stack, the caller cleans the stack.',
  __stdcall: 'Calling convention: arguments on the stack, the callee cleans the stack.',
  __fastcall: 'Calling convention: the first two small arguments in ecx and edx.',
  __x86_64: 'Calling convention like x64, for functions MSVC optimized: integers and pointers at position 1 and 2 in ecx and edx, floats at position 1 to 4 in xmm0 to xmm3, the rest on the stack.',
  __x86_64_output: 'Calling convention `__x86_64` with a hidden pointer to the return value as the first argument (ecx).',
};
const REGISTER = 'Register of this argument, overrides the calling convention.';

function topicAt(line, character)
{
  const sig = /"([^"]*)"?/g;
  let m;
  while ((m = sig.exec(line)))
  {
    const base = m.index + 1, i = character - base;
    if (i < 0 || i >= m[1].length) continue;
    const s = m[1], ch = s[i];
    const at = (topic, a, b) => ({ topic, start: base + a, end: base + b });
    if (ch === '.' && i === 0) return at('.', 0, 1);
    if (ch === '(' || ch === ')') return at('(', i, i + 1);
    if (ch === '?') return at('??', i, i + 1);
    return null;
  }
  const w = wordUnder(line, character);
  if (!w) return null;
  const t = { start: w.start, end: w.end };
  if (S.REGISTERS.includes(w.text) && /<\s*$/.test(w.before)) return { topic: 'register', ...t };
  if (w.text === 'class') return { topic: 'struct', ...t };
  if (Object.hasOwn(TOPICS, w.text)) return { topic: w.text, ...t };
  return null;
}

function docAt(file, text, line, character)
{
  const lineText = text.split(/\r?\n/)[line] || '';
  const t = topicAt(lineText, character);
  if (t) return { ...t, summary: t.topic === 'register' ? REGISTER : TOPICS[t.topic] };
  const r = resolve(file, text, line, character);
  if (!r.location) return null;
  const lines = (r.location.file === path.resolve(file) ? text : fs.readFileSync(r.location.file, 'utf8')).split(/\r?\n/);
  const d = r.declaration;
  const from = d.node && d.node.range ? d.node.range.start.line : r.location.line;
  const to = d.node && d.node.range && d.node.range.end.line - from < 6 ? d.node.range.end.line : r.location.line;
  const code = lines.slice(from, to + 1).map(l => l.trim()).join('\n');
  return { start: r.word.start, end: r.word.end, code, file: r.location.file, where: `${path.basename(r.location.file)}:${r.location.line + 1}` };
}

module.exports = { docAt, topicAt, TOPICS };
