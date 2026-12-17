'use strict';
// Errors libzhlgen rejects or silently gets wrong

const { parse, positionAt } = require('./document');
const { checkSignature } = require('./signature');
const ppexpr = require('./ppexpr');

const CONDITION = { if: 'expr', elif: 'expr', ifdef: 'name', ifndef: 'name', elifdef: 'name', elifndef: 'name' };

function diagnose(text)
{
  const out = [];
  const add = (line, start, end, message, severity = 'error') => out.push({ range: { start: { line, character: start }, end: { line, character: Math.max(end, start + 1) } }, message, severity });
  const addAt = (st, from, to, message, severity) =>
  {
    const a = positionAt(st, from), b = positionAt(st, to);
    out.push({ range: { start: a, end: b.line === a.line ? b : { line: a.line, character: a.character + 1 } }, message, severity: severity || 'error' });
  };

  const stack = [];
  let pendingSig = null, inVtable = false;
  const items = parse(text);

  for (const it of items)
  {
    if (it.type === 'directive')
    {
      if (pendingSig)
      {
        add(pendingSig.line, pendingSig.start - 1, pendingSig.start + pendingSig.sig.length + 1, 'Signature without a declaration before a directive');
        pendingSig = null;
      }
      const at = (msg, sev) => add(it.line, it.start, it.start + 1 + it.name.length, msg, sev);
      const kind = CONDITION[it.name];
      if (kind)
      {
        if (kind === 'name' && !/^[A-Za-z_]\w*$/.test(it.expr))
        {
          add(it.line, it.exprStart, it.exprStart + it.expr.length, `#${it.name} needs one macro name`);
        }
        else if (kind === 'expr')
        {
          const err = ppexpr.check(it.expr);
          if (err) add(it.line, it.exprStart > 0 ? it.exprStart : it.start, it.exprStart + it.expr.length, `#${it.name}: ${err}`);
        }
        if (it.name.startsWith('if')) stack.push({ it, hasElse: false });
        else if (!stack.length) at(`#${it.name} without #if`);
        else if (stack[stack.length - 1].hasElse) at(`#${it.name} after #else`);
      }
      else if (it.name === 'else')
      {
        if (!stack.length) at('#else without #if');
        else if (stack[stack.length - 1].hasElse) at('Second #else');
        else stack[stack.length - 1].hasElse = true;
      }
      else if (it.name === 'endif')
      {
        if (!stack.length) at('#endif without #if');
        else stack.pop();
      }
      else
      {
        at(`#${it.name} is not supported, only #if #ifdef #ifndef #elif #elifdef #elifndef #else #endif`);
      }
      continue;
    }

    if (it.type === 'signature')
    {
      if (pendingSig) add(pendingSig.line, pendingSig.start - 1, pendingSig.start + pendingSig.sig.length + 1, 'Signature without a declaration');
      if (!it.closed) add(it.line, it.start - 1, it.start + it.sig.length, "Signature is missing its closing '\"'");
      else if (!it.colon) add(it.line, it.start + it.sig.length, it.start + it.sig.length + 1, "Signature is missing its ':'");
      for (const e of checkSignature(it.sig))
      {
        add(it.line, it.start + e.start, it.start + e.end, e.message, e.severity);
      }
      pendingSig = it;
      continue;
    }

    if (it.type === 'vtableIndex')
    {
      if (!inVtable) add(it.line, it.start, it.end, `[${it.index}]: is not after a vtable declaration`);
      if (pendingSig) add(pendingSig.line, pendingSig.start - 1, pendingSig.start + pendingSig.sig.length + 1, 'Signature without a declaration');
      pendingSig = { ...it, isIndex: true, sig: '' };
      continue;
    }

    if (it.type === 'struct')
    {
      if (stack.length) add(it.line, it.start, it.nameStart + it.name.length, 'A struct must not be inside #if', 'warning');
      if (pendingSig && !pendingSig.isIndex) pendingSig = null;
      inVtable = false;
      continue;
    }

    const st = it;
    const sig = pendingSig;
    pendingSig = null;
    const nameEnd = st.nameOffset !== undefined ? st.nameOffset + st.name.length : st.text.length;
    const nameAt = (msg, sev) => addAt(st, st.nameOffset || 0, nameEnd, msg, sev);
    const mods = st.modifiers;

    if (st.unterminated) addAt(st, Math.max(0, st.text.trimEnd().length - 1), st.text.trimEnd().length, "Missing ';'");
    if (!st.name) addAt(st, 0, st.text.trimEnd().length, 'Cannot find a name in this declaration');

    if (mods.has('declare') && sig) nameAt('A declared function has no signature: it is implemented in Hyperspace');
    if (mods.has('override') && !inVtable) nameAt('override is not after a vtable declaration');
    if (mods.has('redirect'))
    {
      if (st.redirectModeMissing) nameAt('redirect needs funcMode, sigMode or relMode');
      if (!st.redirectTarget) nameAt('redirect has no ->{target}');
    }
    if (st.redirectTarget)
    {
      const t = st.redirectTarget;
      const off = st.text.indexOf(t.text, t.offset) >= 0 ? st.text.indexOf(t.text, t.offset) : t.offset;
      const end = off + Math.max(1, t.text.length);
      if (!mods.has('redirect')) addAt(st, t.offset, end, '->{…} is only used by redirect', 'warning');
      else if (st.redirectMode === 'sigMode')
      {
        if (!t.quoted) addAt(st, off, end, 'sigMode needs a quoted signature');
        else for (const e of checkSignature(t.text)) addAt(st, off + e.start, off + e.end, e.message, e.severity);
      }
      else if (st.redirectMode === 'relMode' && !/^-?(?:0[xX][0-9a-fA-F]+|\d+)$/.test(t.text))
      {
        addAt(st, off, end, 'relMode needs a number');
      }
      else if (st.redirectMode === 'funcMode' && !/^(?:[A-Za-z_]\w*::)*~?[A-Za-z_]\w*$/.test(t.text))
      {
        addAt(st, off, end, 'funcMode needs a function name');
      }
    }
    if (mods.has('noop') && sig && !/\(/.test(sig.sig) && !/^@/.test(sig.sig))
    {
      nameAt('noop needs a capture () in its signature (or @address+N)', 'warning');
    }

    // same vtable block rules as parsefuncs.lua
    if (st.kind === 'vtable') inVtable = true;
    else if (sig && !sig.isIndex && sig.sig !== '#' && !/^#\[\d+\]$/.test(sig.sig)) inVtable = false;
  }

  if (pendingSig && !pendingSig.isIndex) add(pendingSig.line, pendingSig.start - 1, pendingSig.start + pendingSig.sig.length + 1, 'Signature without a declaration');
  for (const f of stack)
  {
    add(f.it.line, f.it.start, f.it.start + 1 + f.it.name.length, `#${f.it.name} without #endif`);
  }
  return out;
}

module.exports = { diagnose };
