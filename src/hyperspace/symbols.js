'use strict';
// Outline - structs, vtables, functions & variables.

const { parse, positionAt } = require('./document');

function symbols(text)
{
  const out = [];
  let vtable = null, slot = 0, pendingSig = null, pendingIndex = null;

  for (const it of parse(text))
  {
    if (it.type === 'signature')
    {
      pendingSig = it;
      continue;
    }
    if (it.type === 'vtableIndex')
    {
      pendingIndex = it;
      continue;
    }
    if (it.type === 'directive') continue;
    if (it.type === 'struct')
    {
      const end = it.end || { line: it.line, character: it.nameStart + it.name.length };
      out.push({
        name: it.name, kind: 'struct', detail: '',
        range: { start: { line: it.line, character: it.start }, end },
        selectionRange: { start: { line: it.line, character: it.nameStart }, end: { line: it.line, character: it.nameStart + it.name.length } },
        children: [],
      });
      vtable = null;
      continue;
    }
    if (!it.name)
    {
      pendingSig = pendingIndex = null;
      continue;
    }

    const sig = pendingSig, index = pendingIndex;
    pendingSig = pendingIndex = null;
    const nameStart = positionAt(it, it.nameOffset);
    const start = sig ? { line: sig.line, character: sig.start - 1 } : index ? { line: index.line, character: index.start } : it.start;
    const mods = it.modifiers;
    const full = it.qualifier ? `${it.qualifier}::${it.name}` : it.name;
    const sym = {
      name: full,
      kind: it.kind === 'vtable' ? 'vtable' : it.kind === 'function' ? (it.qualifier ? 'method' : 'function') : 'variable',
      detail: [...mods].filter(m => !m.startsWith('__')).concat(it.redirectMode ? [it.redirectMode] : []).join(' '),
      range: { start: { line: start.line, character: start.character }, end: it.end || nameStart },
      selectionRange: { start: nameStart, end: { line: nameStart.line, character: nameStart.character + it.name.length } },
      children: [],
    };

    if (it.kind === 'vtable')
    {
      out.push(sym);
      vtable = sym;
      slot = 0;
      continue;
    }
    const inSlot = vtable && (index || (!sig && it.kind === 'function' && !mods.has('declare') && !mods.has('redirect')) || (sig && /^#/.test(sig.sig)));
    if (sig && !/^#/.test(sig.sig)) vtable = null;
    if (inSlot && vtable)
    {
      if (index) slot = index.index;
      sym.detail = [`[${slot}]`, sym.detail].filter(Boolean).join(' ');
      slot++;
      vtable.children.push(sym);
      vtable.range.end = sym.range.end;
    }
    else
    {
      out.push(sym);
    }
  }
  return out;
}

module.exports = { symbols };
