'use strict';
// Go to Definition: generated header, FTLGameStripped.h, then the .zhl files of the version.

const fs = require('fs');
const path = require('path');
const S = require('./syntax');

const HEADER_BY_PLATFORM = {
  win32: 'FTLGameWin32.h',
  ELF_amd64: 'FTLGameELF64.h',
  ELF_x86: 'FTLGameELF32.h',
  mac: 'FTLGameMacOSAMD64.h',
};

const NOT_NAVIGABLE = new Set([...S.ZHL_KEYWORDS, ...S.CPP_MODIFIERS, ...S.REDIRECT_MODES, ...S.CALLING_CONVENTIONS, ...S.PRIMITIVES, 'struct', 'class', 'enum', 'union', 'namespace', 'depends', 'this', 'true', 'false', 'nullptr', 'NULL', 'std', 'defined']);

const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const cache = new Map();
function readLines(file)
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
  if (c && c.mtimeMs === st.mtimeMs) return c.lines;
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  cache.set(file, { mtimeMs: st.mtimeMs, lines });
  return lines;
}

// <root>/libzhlgen/test/functions/<platform>/<version>/File.zhl
function zhlContext(file)
{
  const parts = path.resolve(file).split(path.sep);
  const i = parts.lastIndexOf('functions');
  if (i < 3 || parts[i - 1] !== 'test' || parts[i - 2] !== 'libzhlgen' || parts.length < i + 3) return null;
  const root = parts.slice(0, i - 2).join(path.sep) || path.sep;
  const platform = parts[i + 1];
  const version = parts.length > i + 3 ? parts[i + 2] : null;
  return { root, platform, version, functionsDir: path.join(root, 'libzhlgen', 'test', 'functions') };
}

function searchFiles(ctx)
{
  if (!ctx) return { headers: [], zhl: [] };
  const headers = [];
  if (HEADER_BY_PLATFORM[ctx.platform]) headers.push(path.join(ctx.root, 'generated', HEADER_BY_PLATFORM[ctx.platform]));
  try
  {
    for (const f of fs.readdirSync(path.join(ctx.functionsDir, ctx.platform)).sort())
    {
      if (/^FTLGameStripped.*\.h$/.test(f)) headers.push(path.join(ctx.functionsDir, ctx.platform, f));
    }
  }
  catch
  {
    // no folder
  }
  const zhl = [];
  if (ctx.version)
  {
    const dir = path.join(ctx.functionsDir, ctx.platform, ctx.version);
    try
    {
      for (const f of fs.readdirSync(dir).sort())
      {
        if (f.endsWith('.zhl')) zhl.push(path.join(dir, f));
      }
    }
    catch
    {
      // no folder
    }
  }
  return { headers: headers.filter(f => fs.existsSync(f)), zhl };
}

function wordAt(line, character)
{
  const sig = /^\s*"[^"]*"/.exec(line);
  if (sig && character < sig[0].length) return null;
  const re = /~?[A-Za-z_]\w*/g;
  let m;
  while ((m = re.exec(line)))
  {
    const start = m.index, end = m.index + m[0].length;
    if (character < start || character > end) continue;
    const before = line.slice(0, start);
    if ((before.match(/"/g) || []).length % 2 === 1 || before.includes('//')) return null;
    if (/^\s*#/.test(line)) return null;
    const q = /(?:([A-Za-z_]\w*)(?:<[^()]*?>)?)\s*::\s*$/.exec(before);
    const qualifier = q ? q[1] : null;
    const name = m[0].replace(/^~/, '');
    if (!qualifier && NOT_NAVIGABLE.has(name)) return null;
    const after = line.slice(end);
    const isCall = /^\s*(?:<[^()]*?>\s*)?\(/.test(after);
    const isParam = !qualifier && /^\s*(?:<\w+>\s*)?[,)=[]/.test(after) && /\([^)]*$/.test(before) && !/\bdepends\s*\([^)]*$/.test(before) && /[\w>*&]\s*$/.test(before);
    return { name, qualifier, start, end, isCall, isParam };
  }
  return null;
}

function findInFiles(files, test)
{
  for (const file of files)
  {
    const lines = readLines(file);
    if (!lines) continue;
    for (let i = 0; i < lines.length; i++)
    {
      const col = test(lines[i], i);
      if (col >= 0) return { file, line: i, character: col };
    }
  }
  return null;
}

const structDef = name => new RegExp(String.raw`^\s*(?:struct|class|union|enum(?:\s+class)?)\s+(?:[A-Za-z_]\w*::)*(${esc(name)})\b(?!\s*;)`);

function findStruct(files, name)
{
  const re = structDef(name);
  return findInFiles(files, line =>
  {
    const m = re.exec(line);
    return m ? m.index + m[0].length - m[1].length : -1;
  });
}

function findMember(files, cls, name)
{
  const sre = structDef(cls);
  const mre = new RegExp(String.raw`(?:^|[^\w:~>.])(~?${esc(name)})\s*(?:\(|;|\[|=|,|:(?!:))`);
  for (const file of files)
  {
    const lines = readLines(file);
    if (!lines) continue;
    for (let i = 0; i < lines.length; i++)
    {
      if (!sre.test(lines[i])) continue;
      const end = new RegExp('^' + /^\s*/.exec(lines[i])[0] + String.raw`\}\}?\s*;`);
      for (let j = i + 1; j < lines.length; j++)
      {
        if (end.test(lines[j])) break;
        if (/^\s*\/\//.test(lines[j])) continue;
        const m = mre.exec(lines[j]);
        if (m) return { file, line: j, character: m.index + m[0].indexOf(m[1]) };
      }
    }
  }
  return null;
}

function findGlobal(files, name)
{
  const n = esc(name);
  const tests = [
    new RegExp(String.raw`^\s*extern\b[^;(]*?\b(${n})\s*(?:;|\[)`),
    new RegExp(String.raw`^\s*(?:LIBZHL_API|LIBZHL_DECLARED|extern)\b[^;]*?[\s*&](${n})\s*\(`),
    new RegExp(String.raw`^\s*typedef\b[^;]*\b(${n})\s*;`),
    new RegExp(String.raw`^\s*#\s*define\s+(${n})\b`),
    new RegExp(String.raw`^\s*(${n})\s*(?:=|,|$)`),
  ];
  for (const re of tests)
  {
    const hit = findInFiles(files, line =>
    {
      const m = re.exec(line);
      return m ? m.index + m[0].lastIndexOf(m[1]) : -1;
    });
    if (hit) return hit;
  }
  return null;
}

// Declaration in the zhl files, excluding the clicked line
function findZhlDeclaration(files, cls, name, skip)
{
  const q = cls ? String.raw`\b${esc(cls)}\s*::\s*` : String.raw`(?:^|[\s*&])`;
  const re = new RegExp(String.raw`^(?!\s*(?:"|//|#)).*?${q}(~?${esc(name)})\s*(?:<[^()]*?>\s*)?[(;[]`, 'd');
  for (const file of files)
  {
    const lines = readLines(file);
    if (!lines) continue;
    for (let i = 0; i < lines.length; i++)
    {
      const m = re.exec(lines[i]);
      if (m && !(skip && skip.file === file && skip.line === i)) return { file, line: i, character: m.indices[1][0] };
    }
  }
  return null;
}

function resolveDefinition(zhlFile, lineText, character, lineNo)
{
  const w = wordAt(lineText, character);
  if (!w || w.isParam) return { word: w, location: null };
  const { headers, zhl } = searchFiles(zhlContext(zhlFile));
  const all = headers.concat(zhl);
  let location = null;
  if (w.qualifier && !w.isCall) location = findStruct(all, w.name);
  if (!location && w.qualifier && w.qualifier !== 'std') location = findMember(all, w.qualifier, w.name);
  if (!location) location = findStruct(all, w.name);
  if (!location) location = findGlobal(headers, w.name);
  if (!location) location = findZhlDeclaration(zhl, w.qualifier, w.name, { file: path.resolve(zhlFile), line: lineNo });
  return { word: w, location };
}

module.exports = { resolveDefinition, wordAt, zhlContext, searchFiles, findStruct, findMember, findGlobal, findZhlDeclaration };
