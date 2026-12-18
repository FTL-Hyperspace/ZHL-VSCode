'use strict';
// Parsed zhl files in the REPENTOGON functions folder.

const fs = require('fs');
const path = require('path');
const { cached } = require('../cache');
const { parse } = require('./parse');

const isZhl = f => f.endsWith('.zhl') || f === 'ExtraTypes';
const listings = new Map();

function files(dir)
{
  const c = listings.get(dir);
  if (c && Date.now() - c.time < 2000) return c.files;
  let names = [];
  try
  {
    names = fs.readdirSync(dir).filter(isZhl).sort();
  }
  catch
  {
    // no folder
  }
  const out = names.map(n => path.join(dir, n));
  listings.set(dir, { time: Date.now(), files: out });
  return out;
}

const parseText = text => ({ ...parse(text), lines: text.split(/\r?\n/) });
const parseFile = file => cached(file, parseText);

const add = (map, key, value) =>
{
  if (!map.has(key)) map.set(key, []);
  map.get(key).push(value);
};

// The folder of `file`, with `text` as the content of `file`
function project(file, text)
{
  const self = path.resolve(file);
  const own = parseText(text);
  const list = files(path.dirname(self)).filter(f => f !== self).map(f => ({ file: f, result: parseFile(f) })).filter(x => x.result);
  list.push({ file: self, result: own });

  const index = { file: self, own, files: list, structs: new Map(), types: new Map(), functions: [], references: new Map(), asms: new Map() };
  for (const { file: f, result } of list)
  {
    for (const it of result.items)
    {
      const at = { file: f, node: it };
      if (it.kind === 'struct')
      {
        add(index.structs, it.name.text, at);
        add(index.types, it.name.text, at);
        for (const fn of it.functions)
        {
          index.functions.push({ file: f, node: fn, qualifier: it.name.text, struct: it });
        }
        for (const v of it.vtables)
        {
          for (const e of v.entries)
          {
            if (e.fn) index.functions.push({ file: f, node: e.fn, qualifier: it.name.text, struct: it, vtable: e });
          }
        }
      }
      else if (it.kind === 'typeinfo' || it.kind === 'typedef') add(index.types, it.name.text, at);
      else if (it.kind === 'function' || it.kind === 'external')
      {
        index.functions.push({ file: f, node: it, qualifier: it.scope.map(s => s.text).join('::') || null });
      }
      else if (it.kind === 'reference') add(index.references, it.name.text, at);
      else if (it.kind === 'asm') add(index.asms, it.name.text, at);
    }
  }
  return index;
}

// Parent structs of a struct, nearest first, each once
function parents(index, struct)
{
  const out = [];
  const seen = new Set([struct.name.text]);
  const queue = struct.bases.map(b => b.parts[b.parts.length - 1].text);
  while (queue.length)
  {
    const name = queue.shift();
    if (seen.has(name)) continue;
    seen.add(name);
    const found = index.structs.get(name);
    if (!found) return null;
    out.push(found[0].node);
    for (const b of found[0].node.bases)
    {
      queue.push(b.parts[b.parts.length - 1].text);
    }
  }
  return out;
}

// Vtable entries with their slot numbers, slots of the first parent go first
function vtableSlots(index, struct, seen = new Set())
{
  if (seen.has(struct.name.text)) return [];
  seen.add(struct.name.text);
  let slots = [];
  const first = struct.bases[0];
  const p = first && index.structs.get(first.parts[first.parts.length - 1].text);
  if (p) slots = vtableSlots(index, p[0].node, seen);
  const own = struct.vtables.length ? struct.vtables[0].entries : [];
  for (const e of own)
  {
    if (e.override)
    {
      const i = slots.findIndex(s => s.entry.fn && s.entry.fn.name.text === e.fn.name.text);
      if (i >= 0) slots[i] = { slot: i, entry: e, struct };
    }
    else slots.push({ slot: slots.length, entry: e, struct });
  }
  return slots;
}

module.exports = { project, parents, vtableSlots, files };
