'use strict';
// Splits a zhl file into signatures, vtable indices, directives, structs & declarations.

const { CALLING_CONVENTIONS } = require('./syntax');

const PREFIX = new RegExp(String.raw`^\s*(?:(redirect)\b(?:\s+(\w+))?|(declare|override|noHook|virtual|static|reference|instruction|offsetVariable|vtable|noop|cleanup|const|unsigned|${CALLING_CONVENTIONS.join('|')})\b)`);
const ID = String.raw`[A-Za-z_]\w*`;
const SCOPED = String.raw`((?:${ID}(?:<[^()]*?>)?\s*::\s*)*)(~?${ID}|operator\s*(?:\(\)|\[\]|[-+*/%^&|~!=<>]+))`;

// Ignore comments
function stripComments(lines)
{
  let inComment = false;
  return lines.map(line =>
  {
    let out = '', inString = false;
    for (let i = 0; i < line.length; i++)
    {
      const two = line.substr(i, 2);
      if (inComment)
      {
        if (two === '*/')
        {
          inComment = false;
          out += '  ';
          i++;
        }
        else out += ' ';
      }
      else if (inString)
      {
        out += line[i];
        if (line[i] === '"') inString = false;
      }
      else if (two === '//')
      {
        out += ' '.repeat(line.length - i);
        break;
      }
      else if (two === '/*')
      {
        inComment = true; out += '  '; i++;
      }
      else
      {
        if (line[i] === '"') inString = true;
        out += line[i];
      }
    }
    return out;
  });
}

function parseStatement(st)
{
  const text = st.text;
  const modifiers = [];
  let rest = 0, m;
  while ((m = PREFIX.exec(text.slice(rest))))
  {
    if (m[1])
    {
      modifiers.push('redirect');
      if (m[2] && /^(?:funcMode|sigMode|relMode)$/.test(m[2])) st.redirectMode = m[2];
      else st.redirectModeMissing = true;
      rest += m[0].length - (st.redirectMode ? 0 : (m[2] || '').length);
    }
    else
    {
      modifiers.push(m[3]);
      rest += m[0].length;
    }
  }
  st.modifiers = new Set(modifiers);

  const target = /->\s*\{\s*(?:"([^"]*)"|([^}\s]*))\s*\}?/.exec(text);
  if (target)
  {
    st.redirectTarget = { text: target[1] !== undefined ? target[1] : target[2], quoted: target[1] !== undefined, offset: target.index };
  }
  const head = target ? text.slice(0, target.index) : text;

  if (st.modifiers.has('vtable'))
  {
    const v = new RegExp(String.raw`\bvtable\s+(${ID})`).exec(head);
    st.kind = 'vtable';
    if (v)
    {
      st.name = v[1];
      st.nameOffset = v.index + v[0].length - v[1].length;
    }
    return st;
  }
  // first name( that is not __declspec or __attribute__
  const fn = new RegExp(SCOPED + String.raw`\s*(?:<[^()]*?>\s*)?\(`, 'g');
  let f;
  while ((f = fn.exec(head)))
  {
    if (f.index < rest || /^(?:__declspec|__attribute__)$/.test(f[2])) continue;
    st.kind = 'function';
    st.qualifier = f[1].replace(/\s+/g, '').replace(/::$/, '') || null;
    st.name = f[2];
    st.nameOffset = f.index + f[1].length;
    return st;
  }
  const v = new RegExp(SCOPED + String.raw`\s*(?:\[[^\]]*\]\s*)?$`).exec(head.replace(/\s+$/, ''));
  st.kind = 'variable';
  if (v)
  {
    st.qualifier = v[1].replace(/\s+/g, '').replace(/::$/, '') || null;
    st.name = v[2];
    st.nameOffset = v.index + v[1].length;
  }
  return st;
}

function parse(text)
{
  const lines = text.split(/\r?\n/);
  const code = stripComments(lines);
  const items = [];
  let depth = 0, struct = null, st = null;

  const flush = () =>
  {
    st.start = st.segments[0];
    st.unterminated = true;
    items.push(parseStatement(st));
    st = null;
  };
  const addCode = (line, character, piece) =>
  {
    for (let i = 0; i < piece.length; i++)
    {
      if (!st)
      {
        if (/\s/.test(piece[i])) continue;
        st = { type: 'statement', text: '', segments: [] };
      }
      if (!st.segments.length || st.segments[st.segments.length - 1].line !== line)
      {
        st.segments.push({ offset: st.text.length, line, character: character + i });
      }
      if (piece[i] === ';')
      {
        st.end = { line, character: character + i + 1 };
        st.start = st.segments[0];
        items.push(parseStatement(st));
        st = null;
        continue;
      }
      st.text += piece[i];
    }
    if (st) st.text += '\n';
  };

  for (let l = 0; l < lines.length; l++)
  {
    let c = code[l];
    let col = 0;

    if (depth > 0)
    {
      const close = c.indexOf('}}');
      if (close < 0) continue;
      depth = 0;
      if (struct)
      {
        struct.end = { line: l, character: close + 2 };
        struct = null;
      }
      col = close + 2;
      const semi = /^\s*;/.exec(c.slice(col));
      if (semi) col += semi[0].length;
    }
    else
    {
      if (st && /^\s*(?:#|"|\[\s*\d+\s*\]\s*:|(?:struct|union)\s)/.test(c)) flush();
      const dir = /^(\s*)#\s*(\w*)\s*(.*?)\s*$/.exec(c);
      if (dir && !st)
      {
        items.push({ type: 'directive', name: dir[2], expr: dir[3], line: l, start: dir[1].length, exprStart: c.indexOf(dir[3], dir[1].length + 1 + dir[2].length) });
        continue;
      }
      const sig = /^(\s*)"([^"]*)("?)(\s*:)?/.exec(c);
      if (sig && !st)
      {
        items.push({ type: 'signature', sig: sig[2], line: l, start: sig[1].length + 1, closed: !!sig[3], colon: !!sig[4] });
        col = sig[0].length;
      }
      const idx = /^(\s*)\[\s*(\d+)\s*\]\s*:/.exec(c);
      if (idx && !st)
      {
        items.push({ type: 'vtableIndex', index: Number(idx[2]), line: l, start: idx[1].length, end: idx[0].length });
        col = idx[0].length;
      }
      const sh = new RegExp(String.raw`^(\s*)(?:struct|union)\s+((?:${ID}\s*::\s*)*${ID})`).exec(c);
      if (sh && !st)
      {
        struct = { type: 'struct', name: sh[2].replace(/\s+/g, ''), line: l, start: sh[1].length, nameStart: sh[0].length - sh[2].length };
        items.push(struct);
        col = sh[0].length;
      }
    }

    // rest of the line like structs or declarations
    while (col < c.length)
    {
      const open = c.indexOf('{{', col);
      if (struct && !struct.end)
      {
        const semi = c.indexOf(';', col);
        if (open >= 0 && (semi < 0 || open < semi))
        {
          const close = c.indexOf('}}', open + 2);
          if (close >= 0)
          {
            struct.end = { line: l, character: close + 2 };
            struct = null;
            col = close + 2;
            const s2 = /^\s*;/.exec(c.slice(col));
            if (s2) col += s2[0].length;
            continue;
          }
          depth = 1;
          break;
        }
        if (semi >= 0)
        {
          struct.end = { line: l, character: semi + 1 };
          struct = null;
          col = semi + 1;
          continue;
        }
        break;
      }
      addCode(l, col, c.slice(col));
      break;
    }
  }
  if (st) flush();
  return items;
}

function positionAt(st, offset)
{
  let seg = st.segments[0];
  for (const x of st.segments)
  {
    if (x.offset <= offset) seg = x;
  }
  return { line: seg.line, character: seg.character + offset - seg.offset };
}

module.exports = { parse, positionAt, stripComments };
