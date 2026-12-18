'use strict';
// Outline - structs with custom fields, functions, vtable slots & the other declarations.

const { project, vtableSlots } = require('./project');
const { tokenRange } = require('./parse');

const range = r => ({ start: r.start, end: r.end });
const words = list => list.filter(Boolean).join(' ');

function symbol(name, kind, detail, r, nameToken, children = [])
{
  return { name, kind, detail, range: range(r), selectionRange: tokenRange(nameToken), children };
}

const fnDetail = f => words([...f.qualifiers.map(q => q.text), f.cc && f.cc.text, f.ret.text]);

function symbols(file, text)
{
  const index = project(file, text);
  const out = [];
  for (const it of index.own.items)
  {
    switch (it.kind)
    {
      case 'struct':
        out.push(struct(index, it));
        break;
      case 'function':
      case 'external':
      {
        const name = [...it.scope.map(s => s.text), it.name.text].join('::');
        const detail = it.kind === 'external' ? words([`external ${it.dll.text}.dll`, fnDetail(it)]) : fnDetail(it);
        out.push(symbol(name, it.scope.length ? 'method' : 'function', detail, it.range, it.name));
        break;
      }
      case 'reference':
        out.push(symbol(it.name.text, 'variable', `reference ${it.type.text}`, it.range, it.name));
        break;
      case 'asm':
        out.push(symbol(it.name.text, 'constant', 'asm', it.range, it.name));
        break;
      case 'typedef':
        out.push(symbol(it.name.text, 'type', `typedef ${it.type.text}`, it.range, it.name));
        break;
      case 'typeinfo':
        out.push(symbol(it.name.text, 'type', 'TypeInfo', it.range, it.name));
        break;
      case 'fptr':
        out.push(symbol(it.name.text, 'field', `${it.ret.text} (*)() : ${it.offset.text}`, it.range, it.name));
        break;
    }
  }
  return out;
}

function struct(index, s)
{
  const children = [];
  for (const f of s.fields)
  {
    children.push(symbol(f.size ? `${f.name.text}[${f.size.text}]` : f.name.text, 'field', `${f.type.text} : ${f.offset.text}`, f.range, f.name));
  }
  for (const f of s.fptrs)
  {
    children.push(symbol(f.name.text, 'field', `${f.ret.text} (*)() : ${f.offset.text}`, f.range, f.name));
  }
  for (const f of s.functions)
  {
    children.push(symbol(f.name.text, 'method', fnDetail(f), f.range, f.name));
  }
  if (s.vtables.length)
  {
    const v = s.vtables[0];
    const slots = vtableSlots(index, s);
    const slotOf = e => (slots.find(x => x.entry === e) || { slot: '?' }).slot;
    const entries = v.entries.map(e =>
    {
      if (!e.fn) return symbol('skip', 'method', `[${slotOf(e)}]`, e.range, e.token);
      return symbol(e.fn.name.text, 'method', words([`[${slotOf(e)}]`, e.override && 'override', e.kind === 'pure' && 'pure', fnDetail(e.fn)]), e.fn.range, e.fn.name);
    });
    children.push(symbol('__vtable', 'vtable', '', v.range, v.token, entries));
  }
  children.sort((a, b) => a.range.start.line - b.range.start.line || a.range.start.character - b.range.start.character);
  const detail = words([s.bases.length && ': ' + s.bases.map(b => b.parts.map(p => p.text).join('::')).join(', '), s.size && `size ${s.size.text}`]);
  return symbol(s.name.text, 'struct', detail, s.range, s.name, children);
}

module.exports = { symbols };
