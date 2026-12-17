'use strict';
// Completion from headers and zhl files of the current version

const fs = require('fs');
const S = require('./syntax');
const { TOPICS } = require('./docs');
const { zhlContext, searchFiles } = require('./resolve');
const { parse } = require('./document');

const REGISTERS_32 = ['eax', 'ebx', 'ecx', 'edx', 'esi', 'edi', 'ebp', 'esp', 'xmm0', 'xmm1', 'xmm2', 'xmm3', 'st0'];
const REGISTERS_64 = ['rax', 'rbx', 'rcx', 'rdx', 'rsi', 'rdi', 'rbp', 'rsp', 'r8', 'r9', 'r10', 'r11', 'r12', 'r13', 'r14', 'r15', 'xmm0', 'xmm1', 'xmm2', 'xmm3', 'xmm4', 'xmm5', 'xmm6', 'xmm7'];
const MACROS = { FTL_VERSION_NUM: 'FTL version, e.g. 10613 for 1.6.13', STEAM_1_6_13_BUILD: 'Steam build of 1.6.13' };
const NOT_MEMBER = new Set(['LIBZHL_API', 'LIBZHL_DECLARED', 'virtual', 'static', 'inline', 'const', 'unsigned', 'signed', 'explicit', 'friend', 'return', 'if', 'for', 'while', 'switch', 'sizeof', 'operator', 'struct', 'class', 'enum', 'union', 'typedef']);

const NOT_TYPE = new Set([...S.ZHL_KEYWORDS, ...S.CPP_MODIFIERS, ...S.CALLING_CONVENTIONS, ...S.REDIRECT_MODES, 'struct', 'union']);

const summary = topic => (TOPICS[topic] ? TOPICS[topic][0] : '');

const cache = new Map();
function cached(file, build)
{
  let st;
  try
  {
    st = fs.statSync(file);
  }
  catch
  {
    return null;
  }
  const c = cache.get(file);
  if (c && c.mtimeMs === st.mtimeMs && c.build === build) return c.value;
  const value = build(fs.readFileSync(file, 'utf8'));
  cache.set(file, { mtimeMs: st.mtimeMs, build, value });
  return value;
}

// Struct name -> members, from a C++ header
function headerIndex(text)
{
  const structs = new Map();
  const stack = [];
  let depth = 0, pending = null;
  for (const raw of text.split(/\r?\n/))
  {
    const line = raw.replace(/\/\/.*$/, '');
    const head = /^\s*(?:struct|class|union)\s+(?:LIBZHL_\w+\s+)?([A-Za-z_]\w*)\b(?!\s*;)/.exec(line);
    if (head)
    {
      pending = head[1];
      if (!structs.has(pending)) structs.set(pending, []);
    }
    else if (stack.length && depth === stack[stack.length - 1].body)
    {
      const members = structs.get(stack[stack.length - 1].name);
      const fn = /(~?[A-Za-z_]\w*)\s*\(/g;
      let m, name = null;
      while ((m = fn.exec(line)))
      {
        if (!NOT_MEMBER.has(m[1]))
        {
          name = m[1];
          break;
        }
      }
      const field = !line.includes('(') && /([A-Za-z_]\w*)\s*(?:\[[^\]]*\])?\s*(?:=[^;]*)?;\s*$/.exec(line);
      if (name) members.push({ name, kind: 'method', detail: line.trim() });
      else if (field && !NOT_MEMBER.has(field[1])) members.push({ name: field[1], kind: 'field', detail: line.trim() });
    }
    for (const ch of line)
    {
      if (ch === '{')
      {
        depth++;
        if (pending)
        {
          if (stack.length && depth === stack[stack.length - 1].body + 1)
          {
            structs.get(stack[stack.length - 1].name).push({ name: pending, kind: 'struct', detail: `struct ${pending}` });
          }
          stack.push({ name: pending, body: depth });
          pending = null;
        }
      }
      else if (ch === '}')
      {
        if (stack.length && stack[stack.length - 1].body === depth) stack.pop();
        depth = Math.max(0, depth - 1);
      }
    }
    if (pending && /;\s*$/.test(line)) pending = null;
  }
  return structs;
}

// Functions, structs and #if macros of a .zhl file
function zhlIndex(text)
{
  const out = { functions: [], structs: [], macros: [] };
  for (const it of parse(text))
  {
    if (it.type === 'struct') out.structs.push(it.name.split('::').pop());
    else if (it.type === 'directive' && /^(?:if|elif|ifdef|ifndef|elifdef|elifndef)$/.test(it.name))
    {
      for (const m of it.expr.matchAll(/[A-Za-z_]\w*/g))
      {
        if (m[0] !== 'defined') out.macros.push(m[0]);
      }
    }
    else if (it.type === 'statement' && it.name && it.kind !== 'vtable')
    {
      out.functions.push({ qualifier: it.qualifier, name: it.name, kind: it.kind, detail: it.text.split('\n')[0].trim() });
    }
  }
  return out;
}

function sources(zhlFile, text)
{
  const ctx = zhlContext(zhlFile);
  const { headers, zhl } = searchFiles(ctx);
  const headerIndexes = headers.map(f => cached(f, headerIndex)).filter(Boolean);
  const zhlIndexes = zhl.filter(f => f !== zhlFile).map(f => cached(f, zhlIndex)).filter(Boolean);
  zhlIndexes.push(zhlIndex(text));
  return { ctx, headerIndexes, zhlIndexes };
}

const unique = items =>
{
  const seen = new Set();
  return items.filter(i => !seen.has(i.kind + i.label) && seen.add(i.kind + i.label));
};

// kind: keyword, function, method, field, struct, constant or register
function complete(zhlFile, text, line, character)
{
  const lineText = text.split(/\r?\n/)[line] || '';
  const before = lineText.slice(0, character);

  // inside a signature or a comment
  if (/^\s*"[^"]*$/.test(before) || /->\s*\{\s*"[^"]*$/.test(before) || before.includes('//')) return [];

  const dir = /^\s*#\s*(\w*)(\s+.*)?$/.exec(before);
  if (dir && !dir[2])
  {
    return S.DIRECTIVES.map(d => ({ label: d, kind: 'keyword', detail: `#${d}`, documentation: summary('#if') }));
  }
  const src = () => sources(zhlFile, text);
  if (dir)
  {
    const macros = new Set([...Object.keys(MACROS), ...src().zhlIndexes.flatMap(z => z.macros)]);
    const items = [...macros].sort().map(m => ({ label: m, kind: 'constant', detail: MACROS[m] || 'macro' }));
    if (/^(?:if|elif)$/.test(dir[1])) items.unshift({ label: 'defined', kind: 'keyword', detail: 'defined(X)', documentation: summary('defined') });
    return items;
  }

  // int a<ecx>, Vector f<esi>( but not std::vector<
  const reg = /([A-Za-z_]\w*)[\s*&]+[A-Za-z_]\w*\s*<\s*\w*$/.exec(before);
  if (reg && !NOT_TYPE.has(reg[1]))
  {
    const ctx = zhlContext(zhlFile);
    const regs = !ctx ? [...REGISTERS_32, ...REGISTERS_64] : /amd64|mac/.test(ctx.platform) ? REGISTERS_64 : REGISTERS_32;
    return [...new Set(regs)].map(r => ({ label: r, kind: 'register', detail: 'register' }));
  }

  if (/\bredirect\s+\w*$/.test(before))
  {
    return S.REDIRECT_MODES.map(m => ({ label: m, kind: 'keyword', detail: 'redirect mode', documentation: summary(m) }));
  }

  const target = /->\s*\{\s*((?:[A-Za-z_]\w*::)*)\w*$/.exec(before);
  if (target)
  {
    const q = target[1].replace(/::$/, '');
    const fns = src().zhlIndexes.flatMap(z => z.functions).filter(f => f.kind === 'function');
    return unique(fns.filter(f => q ? f.qualifier === q : true).map(f => ({
      label: q || !f.qualifier ? f.name : `${f.qualifier}::${f.name}`, kind: f.qualifier ? 'method' : 'function', detail: f.detail,
    })));
  }

  const member = /([A-Za-z_]\w*)\s*::\s*~?\w*$/.exec(before);
  if (member)
  {
    const { headerIndexes, zhlIndexes } = src();
    const items = [];
    for (const h of headerIndexes)
    {
      for (const m of h.get(member[1]) || [])
      {
        items.push({ label: m.name, kind: m.kind, detail: m.detail });
      }
    }
    for (const z of zhlIndexes)
    {
      for (const f of z.functions)
      {
        if (f.qualifier === member[1]) items.push({ label: f.name, kind: f.kind === 'function' ? 'method' : 'field', detail: f.detail });
      }
    }
    return unique(items);
  }

  const types = () =>
  {
    const { headerIndexes, zhlIndexes } = src();
    const names = new Set();
    for (const h of headerIndexes)
    {
      for (const n of h.keys())
      {
        names.add(n);
      }
    }
    for (const z of zhlIndexes)
    {
      for (const n of z.structs)
      {
        names.add(n);
      }
    }
    return [...names].sort().map(n => ({ label: n, kind: 'struct', detail: 'struct' }));
  };

  if (/\bdepends\s*\([^)]*$/.test(before)) return types();

  const inParams = /\([^()]*$/.test(before);
  const words = [
    ...(inParams ? [] : S.ZHL_KEYWORDS.map(k => ({ label: k, kind: 'keyword', detail: 'ZHL', documentation: summary(k) }))),
    ...S.CPP_MODIFIERS.map(k => ({ label: k, kind: 'keyword', detail: 'C++' })),
    ...(inParams ? [] : S.CALLING_CONVENTIONS.map(c => ({ label: c, kind: 'keyword', detail: 'calling convention', documentation: summary('callconv') }))),
    ...S.PRIMITIVES.map(p => ({ label: p, kind: 'keyword', detail: 'type' })),
  ];
  return words.concat(types());
}

module.exports = { complete, headerIndex, zhlIndex };
