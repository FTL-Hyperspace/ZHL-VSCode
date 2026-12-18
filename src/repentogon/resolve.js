'use strict';
// Go to Definition over the .zhl files of the functions folder.

const { project, parents } = require('./project');
const S = require('./syntax');
const { wordUnder } = require('../text');

const NOT_NAVIGABLE = new Set([...S.QUALIFIERS, ...S.CALLING_CONVENTIONS, ...S.REGISTERS, ...S.ZHL_KEYWORDS, ...S.TYPEINFO_KEYS, ...S.VISIBILITY, ...S.SIMPLE_TYPES, 'struct', 'class', 'const', 'operator', 'this', 'std', 'return', 'true', 'false', 'nullptr', 'NULL', 'inline', 'if', 'else', 'for', 'while', 'sizeof']);

function wordAt(line, character)
{
  const w = wordUnder(line, character);
  if (!w) return null;
  const q = /([A-Za-z_]\w*)\s*::\s*$/.exec(w.before);
  const qualifier = q ? q[1] : null;
  if (!qualifier && NOT_NAVIGABLE.has(w.text)) return null;
  return { name: w.text, qualifier, start: w.start, end: w.end, isCall: /^\s*\(/.test(line.slice(w.end)) };
}

const loc = (file, t) => ({ file, line: t.start.line, character: t.start.character });

// Members of a struct and its parents: [{ file, token, struct, node }]
function members(index, structName, name)
{
  const out = [];
  const defs = index.structs.get(structName) || [];
  for (const { file, node } of defs)
  {
    const chain = [{ file, node }, ...(parents(index, node) || []).map(p => ({ file: fileOf(index, p), node: p }))];
    for (const { file: f, node: s } of chain)
    {
      const add = (t, n) =>
      {
        if (t.text === name) out.push({ file: f, token: t, struct: s, node: n });
      };
      for (const x of s.fields)
      {
        add(x.name, x);
      }
      for (const x of s.fptrs)
      {
        add(x.name, x);
      }
      for (const x of s.functions)
      {
        add(x.name, x);
      }
      for (const v of s.vtables)
      {
        for (const e of v.entries)
        {
          if (e.fn) add(e.fn.name, e.fn);
        }
      }
      for (const g of s.generic)
      {
        const m = new RegExp(String.raw`(?:^|[^\w:~>.])(${name})\s*\(`).exec(g.text);
        if (m) out.push({ file: f, token: tokenInCode(g, m.index + m[0].indexOf(m[1]), name), struct: s, node: g });
      }
    }
    for (const fn of index.functions)
    {
      if (!fn.struct && fn.qualifier && fn.qualifier.split('::').pop() === structName && fn.node.name.text === name) out.push({ file: fn.file, token: fn.node.name, node: fn.node });
    }
  }
  return out;
}

const fileOf = (index, node) => (index.structs.get(node.name.text) || [{ file: index.file }])[0].file;

function tokenInCode(g, offset, text)
{
  const before = g.text.slice(0, offset).split('\n');
  const line = g.start.line + before.length - 1;
  const character = before.length === 1 ? g.start.character + offset : before[before.length - 1].length;
  return { text, start: { line, character }, stop: { line, character: character + text.length } };
}

function types(index, name)
{
  const out = [];
  for (const { file, node } of index.types.get(name) || [])
  {
    out.push({ file, token: node.name, node });
  }
  return out;
}

function globals(index, name)
{
  const out = [];
  for (const fn of index.functions)
  {
    if (!fn.qualifier && fn.node.name.text === name) out.push({ file: fn.file, token: fn.node.name, node: fn.node });
  }
  for (const map of [index.references, index.asms])
  {
    for (const { file, node } of map.get(name) || [])
    {
      out.push({ file, token: node.name, node });
    }
  }
  return out;
}

function anyMember(index, name)
{
  const out = [];
  for (const [structName] of index.structs)
  {
    out.push(...members(index, structName, name).filter(m => m.struct && m.struct.name.text === structName));
  }
  return out;
}

const contains = (r, line, character) => (r.start.line < line || (r.start.line === line && r.start.character <= character)) && (r.end.line > line || (r.end.line === line && r.end.character >= character));

// Declarations of the word under the cursor
function candidates(index, w, line, character)
{
  const lists = [];
  if (w.qualifier)
  {
    lists.push(members(index, w.qualifier, w.name));
    if (index.types.has(w.name)) lists.push(types(index, w.name));
  }
  else
  {
    const enclosing = index.own.items.find(it => it.kind === 'struct' && contains(it.range, line, character));
    if (!w.isCall) lists.push(types(index, w.name));
    if (enclosing) lists.push(members(index, enclosing.name.text, w.name));
    lists.push(types(index, w.name), globals(index, w.name), anyMember(index, w.name));
  }
  return lists.flat();
}

function resolve(file, text, line, character)
{
  const lineText = text.split(/\r?\n/)[line] || '';
  const w = wordAt(lineText, character);
  if (!w) return { word: null, location: null };
  const index = project(file, text);
  const self = c => c.file === index.file && c.token.start.line === line && c.token.start.character === w.start;
  const pick = candidates(index, w, line, character).find(c => !self(c));
  return { word: w, location: pick ? loc(pick.file, pick.token) : null, declaration: pick || null };
}

module.exports = { resolve, wordAt, members, types, globals };
