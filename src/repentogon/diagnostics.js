'use strict';
// Errors ParserCore.cpp, TypeValidator.cpp or SigScan would report

const path = require('path');
const { project, parents } = require('./project');
const { checkSignature } = require('./signature');
const { tokenRange } = require('./parse');

const sameShape = (a, b) => a.name.text === b.name.text && a.params.length === b.params.length;
const baseName = b => b.parts[b.parts.length - 1].text;

function diagnose(file, text)
{
  const index = project(file, text);
  const out = [];
  const add = (range, message, severity = 'error') => out.push({ range, message, severity });
  const at = (t, message, severity) => add(tokenRange(t), message, severity);

  for (const e of index.own.errors)
  {
    add(e.range, e.message);
  }

  const signature = (sig, reference) =>
  {
    const t = sig.token;
    for (const e of checkSignature(sig.text, reference))
    {
      add({ start: { line: t.start.line, character: t.start.character + 1 + e.start }, end: { line: t.start.line, character: t.start.character + 1 + e.end } }, e.message, e.severity);
    }
  };

  const fn = (f, member) =>
  {
    const seen = new Map();
    for (const q of f.qualifiers)
    {
      if (seen.has(q.text)) at(q, `${q.text} is repeated`, 'warning');
      seen.set(q.text, q);
    }
    const cc = f.cc && f.cc.text;
    if (seen.has('static') && seen.has('virtual')) at(f.name, 'static and virtual together');
    if (cc === '__thiscall' && seen.has('static')) at(f.cc, '__thiscall on a static function');
    if (cc === '__thiscall' && !member && !f.scope.length) at(f.cc, '__thiscall on a function outside a struct');
    if (seen.has('cleanup') && cc && cc !== '__cdecl') at(seen.get('cleanup'), `cleanup on a ${cc} function`);
    if (seen.has('cleanup') && cc === '__cdecl') at(seen.get('cleanup'), '__cdecl functions already clean up', 'warning');
    const regs = new Map();
    for (const p of f.params)
    {
      if (!p.reg) continue;
      if (regs.has(p.reg.text)) at(p.reg, `Register ${p.reg.text} is already used by ${regs.get(p.reg.text)}`);
      else regs.set(p.reg.text, p.name.text);
    }
  };

  const asms = [];
  for (const { file: f, result } of index.files)
  {
    for (const it of result.items)
    {
      if (it.kind === 'asm') asms.push({ file: f, it });
    }
  }
  const asmDuplicate = it =>
  {
    const other = asms.find(x => x.it !== it && x.it.name.text === it.name.text && (x.file !== index.file || x.it.range.start.line < it.range.start.line));
    if (!other) return;
    const where = other.file === index.file ? `line ${other.it.range.start.line + 1}` : path.basename(other.file);
    if (other.it.sig.text === it.sig.text) at(it.name, `asm ${it.name.text} is already defined (${where})`, 'warning');
    else at(it.name, `asm ${it.name.text} is already defined with another signature (${where})`);
  };

  for (const it of index.own.items)
  {
    if (it.kind === 'function' || it.kind === 'external')
    {
      if (it.sig) signature(it.sig, false);
      fn(it, false);
      if (it.kind === 'external' && !it.scope.length) at(it.name, `external function ${it.name.text} needs a namespace: Name::${it.name.text}`);
    }
    else if (it.kind === 'reference') signature(it.sig, true);
    else if (it.kind === 'asm')
    {
      signature(it.sig, false);
      asmDuplicate(it);
    }
    else if (it.kind === 'typeinfo')
    {
      const keys = new Set();
      for (const d of it.defs)
      {
        if (keys.has(d.key.text)) at(d.key, `${d.key.text} is given twice`);
        keys.add(d.key.text);
      }
    }
    else if (it.kind === 'struct') struct(it);
  }

  function struct(s)
  {
    for (const f of s.functions)
    {
      signature(f.sig, false);
      fn(f, true);
    }
    for (const v of s.vtables.slice(1))
    {
      at(v.token, `${s.name.text} has more than one __vtable`);
    }
    if (s.bases.length > 1 && s.vtables.length) at(s.vtables[0].token, 'libzhlgen has no vtable slots with more than one parent');
    for (const d of s.depends)
    {
      if (!index.types.has(d.text)) at(d, `Dependency ${d.text} is not defined in a .zhl file`, 'warning');
    }
    for (const b of s.bases)
    {
      const n = b.parts[b.parts.length - 1];
      if (!index.structs.has(n.text)) at(n, `Parent ${n.text} is not a struct of the .zhl files`, 'warning');
    }

    const offsets = new Map();
    for (const f of s.fields)
    {
      const value = Number(f.offset.text);
      if (offsets.has(value)) at(f.offset, `${f.name.text} has the same offset as ${offsets.get(value)}`);
      else offsets.set(value, f.name.text);
      if (f.size || /[*&]/.test(f.type.text) || f.type.names.length !== 1 || f.type.names[0].length !== 1) continue;
      const tn = f.type.names[0][0].text;
      if (!index.structs.has(tn) || tn === s.name.text) continue;
      const ok = s.depends.some(d => d.text === tn) || (parents(index, s) || []).some(p => p.name.text === tn) || s.bases.some(b => baseName(b) === tn);
      if (!ok) at(f.type.names[0][0], `${tn} is a struct used by value: add it to depends (…)`);
    }

    const entries = s.vtables.length ? s.vtables[0].entries : [];
    const ps = parents(index, s);
    const inherited = ps ? ps.flatMap(p => (p.vtables.length ? p.vtables[0].entries : []).filter(e => e.fn).map(e => ({ e, p }))) : null;
    for (const e of entries)
    {
      if (e.kind === 'function') signature(e.sig, false);
      if (!e.fn) continue;
      fn(e.fn, true);
      if (e.override)
      {
        if (entries.some(o => o !== e && !o.override && o.fn && sameShape(o.fn, e.fn))) at(e.fn.name, `${e.fn.name.text} overrides itself`);
        else if (inherited && !inherited.some(x => sameShape(x.e.fn, e.fn))) at(e.override, `No parent vtable has ${e.fn.name.text}`);
      }
      else if (inherited)
      {
        const hit = inherited.find(x => sameShape(x.e.fn, e.fn));
        if (hit) at(e.fn.name, `${e.fn.name.text} is in the vtable of ${hit.p.name.text}: it needs override`);
      }
    }
  }

  return out;
}

module.exports = { diagnose };
