'use strict';
// Completion from REPNTOGON zhl files of the functions folder

const S = require('./syntax');
const { project, parents } = require('./project');
const { tokenize } = require('./parse');
const { TOPICS } = require('./docs');

const keyword = (label, detail) => ({ label, kind: 'keyword', detail, documentation: Object.hasOwn(TOPICS, label) ? TOPICS[label] : undefined });

// Innermost block around the offset: top, struct, vtable or typeinfo
function blockAt(text, offset)
{
  const stack = [];
  const toks = tokenize(text).tokens;
  for (let i = 0; i < toks.length && toks[i].offset < offset; i++)
  {
    const t = toks[i];
    if (t.type === 'GenericCode' && t.end > offset) return 'code';
    if (t.type === 'LeftBrace')
    {
      const vt = i > 0 && toks[i - 1].type === 'Vtable';
      const ti = i > 1 && toks[i - 2].type === 'TypeInfo';
      stack.push(vt ? 'vtable' : ti ? 'typeinfo' : 'struct');
    }
    else if (t.type === 'RightBrace') stack.pop();
  }
  return stack.length ? stack[stack.length - 1] : 'top';
}

function typeNames(index)
{
  const out = [];
  for (const [name, defs] of index.types)
  {
    out.push({ label: name, kind: 'struct', detail: defs[0].node.kind === 'struct' ? 'struct' : defs[0].node.kind });
  }
  return out.sort((a, b) => a.label.localeCompare(b.label));
}

function memberItems(index, struct)
{
  const out = [];
  const seen = new Set();
  const add = (label, kind, detail) =>
  {
    if (!seen.has(label)) out.push({ label, kind, detail });
    seen.add(label);
  };
  const defs = index.structs.get(struct);
  const chain = defs ? [defs[0].node, ...(parents(index, defs[0].node) || [])] : [];
  for (const s of chain)
  {
    for (const f of s.fields)
    {
      add(f.name.text, 'field', `${f.type.text} : ${f.offset.text}`);
    }
    for (const f of s.fptrs)
    {
      add(f.name.text, 'field', `${f.ret.text} (*)() : ${f.offset.text}`);
    }
    for (const f of s.functions)
    {
      add(f.name.text, 'method', f.ret.text);
    }
    for (const v of s.vtables)
    {
      for (const e of v.entries)
      {
        if (e.fn) add(e.fn.name.text, 'method', `virtual ${e.fn.ret.text}`);
      }
    }
  }
  for (const fn of index.functions)
  {
    if (!fn.struct && fn.qualifier && fn.qualifier.split('::').pop() === struct) add(fn.node.name.text, 'method', fn.node.ret.text);
  }
  return out;
}

function complete(file, text, line, character)
{
  const lines = text.split(/\r?\n/);
  const before = (lines[line] || '').slice(0, character);
  if (/"[^"]*$/.test(before.replace(/"[^"]*"/g, '')) || before.includes('//')) return [];
  const offset = lines.slice(0, line).reduce((n, l) => n + l.length + 1, 0) + character;
  const block = blockAt(text, offset);
  if (block === 'code') return [];
  if (block === 'typeinfo') return S.TYPEINFO_KEYS.map(k => keyword(k, 'TypeInfo'));

  if (/[A-Za-z_]\w*[\s*&]+[A-Za-z_]\w*\s*<\s*\w*$/.test(before) && /\([^)]*$/.test(before))
  {
    return S.REGISTERS.map(r => ({ label: r, kind: 'register', detail: 'register' }));
  }
  const index = project(file, text);
  const member = /([A-Za-z_]\w*)\s*::\s*\w*$/.exec(before);
  if (member) return memberItems(index, member[1]);
  if (/\bdepends\s*\([^)]*$/.test(before) || /\b(?:struct|class)\s+\w+[^{;]*:\s*(?:public\s+)?\w*$/.test(before))
  {
    return typeNames(index).filter(t => t.detail === 'struct');
  }

  const inParams = /\([^()]*$/.test(before);
  const words = [];
  if (!inParams)
  {
    if (block === 'top') words.push(...['struct', 'class', 'reference', 'typedef', 'TypeInfo', 'external', 'asm'].map(k => keyword(k, 'ZHL')));
    if (block === 'struct') words.push(keyword('__vtable', 'ZHL'));
    if (block === 'vtable') words.push(...['skip', 'pure', 'override'].map(k => keyword(k, 'ZHL')));
    words.push(...S.QUALIFIERS.map(k => keyword(k, 'qualifier')));
    if (block === 'top') words.push(...S.CALLING_CONVENTIONS.map(k => keyword(k, 'calling convention')));
  }
  words.push(keyword('const', 'C++'), ...S.SIMPLE_TYPES.map(p => keyword(p, 'type')));
  return words.concat(typeNames(index));
}

module.exports = { complete, blockAt };
