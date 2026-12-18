'use strict';
// Lexer and parser for the proprietary REPENTOGON zhl files, following libzhlgen/ZHLLexer.g4 & ZHLParser.g4.

const S = require('./syntax');

const KEYWORDS = {
  external: 'External', class: 'Class', struct: 'Struct', reference: 'Reference', depends: 'Depends', typedef: 'Typedef', const: 'Const',
  TypeInfo: 'TypeInfo', Size: 'Size', Synonym: 'Synonym', Align: 'Align', __vtable: 'Vtable', skip: 'Skip', pure: 'Pure', override: 'Override', asm: 'Asm', operator: 'Operator',
};
const groups = [[S.QUALIFIERS, 'Qualifier'], [S.CALLING_CONVENTIONS, 'CallingConvention'], [S.REGISTERS, 'Register'], [S.VISIBILITY, 'Visibility']];
for (const [list, type] of groups)
{
  for (const w of list)
  {
    KEYWORDS[w] = type;
  }
}
for (const w of S.SIMPLE_TYPES)
{
  KEYWORDS[w] = w[0].toUpperCase() + w.slice(1);
}
const PUNCT = { ':': 'Colon', ';': 'Semi', '(': 'LeftParen', ')': 'RightParen', ',': 'Comma', '*': 'Star', '<': 'Lt', '>': 'Gt', '[': 'LeftBracket', ']': 'RightBracket', '{': 'LeftBrace', '}': 'RightBrace', '&': 'Ref', '"': 'DoubleQuote' };
const SIMPLE = new Set(['Unsigned', 'Signed', 'Long', 'Short', 'Int', 'Char', 'Bool', 'Float', 'Double', 'Void']);

const STICKY = {
  sig: /"\.?[0-9A-Fa-f?]+"(:)?/y,
  refSig: /"\.?[0-9A-Fa-f()?]+":/y,
  name: /[a-zA-Z_][a-zA-Z0-9_]*/y,
  number: /0x[0-9a-fA-F]+|[0-9]+/y,
  op: /[+\-*/]=|==|[+\-/=]/y,
};

function tokenize(text)
{
  const tokens = [];
  const lineStarts = [0];
  for (let i = 0; i < text.length; i++)
  {
    if (text[i] === '\n') lineStarts.push(i + 1);
  }
  const position = offset =>
  {
    let lo = 0, hi = lineStarts.length - 1;
    while (lo < hi)
    {
      const mid = (lo + hi + 1) >> 1;
      if (lineStarts[mid] <= offset) lo = mid;
      else hi = mid - 1;
    }
    return { line: lo, character: offset - lineStarts[lo] };
  };
  const match = (re, i) =>
  {
    re.lastIndex = i;
    return re.exec(text);
  };
  const push = (type, start, end) => tokens.push({ type, text: text.slice(start, end), offset: start, end, start: position(start), stop: position(end) });

  let i = 0;
  while (i < text.length)
  {
    const c = text[i];
    if (c === ' ' || c === '\t' || c === '\r' || c === '\n')
    {
      i++;
      continue;
    }
    if (text.startsWith('//', i))
    {
      const nl = text.slice(i).search(/[\r\n]/);
      i = nl < 0 ? text.length : i + nl;
      continue;
    }
    if (text.startsWith('/*', i))
    {
      const close = text.indexOf('*/', i + 2);
      if (close >= 0)
      {
        i = close + 2;
        continue;
      }
    }
    if (text.startsWith('{{', i))
    {
      const close = text.indexOf('}}', i + 2);
      if (close >= 0)
      {
        push('GenericCode', i, close + 2);
        i = close + 2;
        continue;
      }
    }
    if (c === '"')
    {
      const s = match(STICKY.sig, i), r = match(STICKY.refSig, i);
      if (s && (!r || s[0].length >= r[0].length))
      {
        push(s[1] ? 'Signature' : 'ColonLessSignature', i, i + s[0].length);
        i += s[0].length;
        continue;
      }
      if (r)
      {
        push('ReferenceSignature', i, i + r[0].length);
        i += r[0].length;
        continue;
      }
    }
    let m = match(STICKY.name, i);
    if (m)
    {
      push(Object.hasOwn(KEYWORDS, m[0]) ? KEYWORDS[m[0]] : 'Name', i, i + m[0].length);
      i += m[0].length;
      continue;
    }
    m = match(STICKY.number, i);
    if (m)
    {
      push('Number', i, i + m[0].length);
      i += m[0].length;
      continue;
    }
    m = match(STICKY.op, i);
    if (m)
    {
      push('OpSymbol', i, i + m[0].length);
      i += m[0].length;
      continue;
    }
    push(PUNCT[c] || 'Any', i, i + 1);
    i++;
  }
  return { tokens, position, end: position(text.length) };
}

const DESCRIBE = {
  Semi: "';'", Colon: "':'", LeftParen: "'('", RightParen: "')'", Comma: "','", Lt: "'<'", Gt: "'>'", LeftBrace: "'{'", RightBrace: "'}'", RightBracket: "']'",
  Name: 'a name', Number: 'a number', Register: 'a register', Signature: 'a signature', ColonLessSignature: 'a signature without \':\'', Star: "'*'",
};

class ParseError extends Error
{
  constructor(message, token)
  {
    super(message);
    this.token = token;
  }
}

function parse(text)
{
  const lex = tokenize(text);
  const toks = lex.tokens;
  const eof = { type: 'EOF', text: '', offset: text.length, end: text.length, start: lex.end, stop: lex.end };
  let p = 0;
  const errors = [];

  const peek = (k = 0) => toks[p + k] || eof;
  const at = (...types) => types.includes(peek().type);
  const next = () => toks[p++] || eof;
  const shown = t => (t.type === 'EOF' ? 'end of file' : `'${t.text.length > 30 ? t.text.slice(0, 30) + '…' : t.text}'`);
  const fail = (what, t = peek()) =>
  {
    throw new ParseError(`Expected ${what}, found ${shown(t)}`, t);
  };
  const expect = (type, what) => (at(type) ? next() : fail(what || DESCRIBE[type] || type));
  const opt = type => (at(type) ? next() : null);
  const span = (a, b) => ({ start: a.start, end: b.stop });
  const last = () => toks[p - 1] || eof;

  // Name (:: functionName)*
  const nestedName = () =>
  {
    const parts = [expect('Name', 'a name')];
    while (at('Colon') && peek(1).type === 'Colon')
    {
      p += 2;
      parts.push(functionName());
    }
    return parts;
  };
  const functionName = () =>
  {
    if (at('Operator'))
    {
      const op = next();
      const sym = expect('OpSymbol', 'an operator symbol (+ - / = == += -= *= /=)');
      return { ...op, text: 'operator' + sym.text, end: sym.end, stop: sym.stop };
    }
    return expect('Name', 'a name');
  };

  const isTypeStart = () => at('Const', 'Name') || SIMPLE.has(peek().type);

  function type()
  {
    const first = peek();
    const names = [];
    opt('Const');
    if (SIMPLE.has(peek().type))
    {
      while (SIMPLE.has(peek().type))
      {
        next();
      }
    }
    else if (at('Name'))
    {
      const parts = nestedName();
      names.push(parts);
    }
    else fail('a type');
    opt('Const');
    if (at('Lt'))
    {
      next();
      const inner = [type()];
      while (opt('Comma'))
      {
        inner.push(type());
      }
      expect('Gt');
      for (const t of inner)
      {
        names.push(...t.names);
      }
    }
    while (at('Ref', 'Star'))
    {
      if (next().type === 'Ref') opt('Ref');
      else opt('Const');
    }
    const end = last();
    return { text: text.slice(first.offset, end.end).replace(/\s+/g, ' '), names, range: span(first, end) };
  }

  const fullName = () =>
  {
    const name = expect('Name', 'a name');
    let size = null;
    if (opt('LeftBracket'))
    {
      size = expect('Number');
      expect('RightBracket');
    }
    return { name, size };
  };

  function funArgs()
  {
    const params = [];
    if (at('RightParen')) return params;
    do
    {
      const t = type();
      const { name, size } = fullName();
      let reg = null;
      if (opt('Lt'))
      {
        reg = expect('Register', 'a register (eax ebx ecx edx esi edi esp ebp xmm0-xmm7)');
        expect('Gt');
      }
      params.push({ type: t, name, size, reg });
    }
    while (opt('Comma'));
    return params;
  }

  const qualifiers = () =>
  {
    const out = [];
    while (at('Qualifier'))
    {
      out.push(next());
    }
    return out;
  };

  // Qualifier* CallingConvention? type nestedName ( funArgs? ) ;
  function topFunction(first)
  {
    const quals = qualifiers();
    const cc = opt('CallingConvention');
    const ret = type();
    const parts = nestedName();
    expect('LeftParen');
    const params = funArgs();
    expect('RightParen');
    const semi = expect('Semi');
    const name = parts[parts.length - 1];
    return { qualifiers: quals, cc, ret, scope: parts.slice(0, -1), name, params, range: span(first, semi) };
  }

  // Qualifier* type functionName ( funArgs? ) ;
  function classFunction(first)
  {
    const quals = qualifiers();
    if (at('CallingConvention')) fail('a type (no calling convention inside a struct)');
    const ret = type();
    const name = functionName();
    expect('LeftParen');
    const params = funArgs();
    expect('RightParen');
    const semi = expect('Semi');
    return { qualifiers: quals, cc: null, ret, scope: [], name, params, range: span(first, semi) };
  }

  const signatureOf = t => ({ text: t.text.replace(/^"|"?:?$/g, ''), token: t });

  // type ( CC? Name::*Name ) ( types ) : Number ;
  function functionPtr(first, ret)
  {
    expect('LeftParen');
    const cc = opt('CallingConvention');
    let cls = null;
    if (at('Name') && peek(1).type === 'Colon')
    {
      cls = [next()];
      expect('Colon');
      expect('Colon');
      while (at('Name') && peek(1).type === 'Colon')
      {
        cls.push(next());
        expect('Colon');
        expect('Colon');
      }
    }
    expect('Star');
    while (at('Star'))
    {
      next();
    }
    const name = expect('Name');
    expect('RightParen');
    expect('LeftParen');
    const params = [];
    if (!at('RightParen'))
    {
      do
      {
        params.push(type());
        if (at('Name')) fullName();
      }
      while (opt('Comma'));
    }
    expect('RightParen');
    expect('Colon', "':' and the offset");
    const offset = expect('Number', 'the offset');
    const semi = expect('Semi');
    return { kind: 'fptr', ret, cc, cls, name, params, offset, range: span(first, semi) };
  }

  function vtable(first)
  {
    next();
    expect('LeftBrace');
    const entries = [];
    while (!at('RightBrace', 'EOF'))
    {
      const s = peek();
      try
      {
        if (opt('Skip'))
        {
          entries.push({ kind: 'skip', token: s, range: span(s, expect('Semi')) });
        }
        else if (opt('Pure'))
        {
          entries.push({ kind: 'pure', token: s, fn: classFunction(s) });
        }
        else
        {
          const ov = opt('Override');
          if (!at('Signature')) badSignature();
          const sig = expect('Signature', ov ? 'a signature after override' : 'a signature, skip, pure or override');
          entries.push({ kind: 'function', override: ov, sig: signatureOf(sig), fn: classFunction(s) });
        }
      }
      catch (e)
      {
        recover(e, ['Signature', 'Override', 'Skip', 'Pure', 'RightBrace']);
      }
    }
    if (!entries.length) errors.push({ message: '__vtable needs at least one entry', range: span(first, peek()) });
    expect('RightBrace');
    const semi = expect('Semi');
    return { kind: 'vtable', token: first, entries, range: span(first, semi) };
  }

  function classDecl(first)
  {
    next();
    const name = expect('Name', 'the struct name');
    if (opt('Semi')) return { kind: 'forward', name, range: span(first, last()) };
    const depends = [];
    if (opt('Depends'))
    {
      expect('LeftParen');
      depends.push(expect('Name'));
      while (opt('Comma'))
      {
        depends.push(expect('Name'));
      }
      expect('RightParen');
    }
    const bases = [];
    if (opt('Colon'))
    {
      do
      {
        const vis = opt('Visibility');
        bases.push({ visibility: vis, parts: nestedName() });
      }
      while (opt('Comma'));
    }
    expect('LeftBrace', "'{'");
    const st = { kind: 'struct', keyword: first, name, depends, bases, fields: [], functions: [], vtables: [], generic: [], fptrs: [], forwards: [], size: null };
    while (!at('RightBrace', 'EOF'))
    {
      const s = peek();
      try
      {
        if (at('Vtable')) st.vtables.push(vtable(s));
        else if (at('Signature'))
        {
          next();
          st.functions.push({ sig: signatureOf(s), ...classFunction(s) });
        }
        else if (at('GenericCode')) st.generic.push(next());
        else if (at('Struct', 'Class') && peek(1).type === 'Name' && peek(2).type === 'Semi')
        {
          next();
          const n = next();
          st.forwards.push({ kind: 'forward', name: n, range: span(s, next()) });
        }
        else if (isTypeStart())
        {
          const t = type();
          if (at('LeftParen')) st.fptrs.push(functionPtr(s, t));
          else
          {
            const names = [];
            do
            {
              while (opt('Star'))
              {
                opt('Const');
              }
              const fn = fullName();
              expect('Colon', "':' and the offset");
              names.push({ ...fn, offset: expect('Number', 'the offset') });
            }
            while (opt('Comma'));
            const semi = expect('Semi');
            for (const n of names)
            {
              st.fields.push({ kind: 'field', type: t, ...n, range: span(s, semi) });
            }
          }
        }
        else if (at('ColonLessSignature', 'ReferenceSignature', 'DoubleQuote')) badSignature();
        else if (at('Override', 'Skip', 'Pure')) fail('a member: override, skip and pure belong inside __vtable');
        else fail('a field, a signature, __vtable or {{ }}');
      }
      catch (e)
      {
        recover(e, ['Signature', 'Vtable', 'GenericCode', 'RightBrace']);
      }
    }
    expect('RightBrace', "'}'");
    if (opt('Colon')) st.size = expect('Number', 'the struct size');
    st.range = span(first, expect('Semi'));
    return st;
  }

  function typeInfo(first)
  {
    next();
    const name = expect('Name');
    expect('LeftBrace');
    const defs = [];
    do
    {
      const key = peek();
      if (opt('Size') || opt('Align')) defs.push({ key, value: expect('Number') });
      else if (opt('Synonym')) defs.push({ key, value: type() });
      else fail('Size, Synonym or Align');
      expect('Semi');
    }
    while (!at('RightBrace', 'EOF'));
    expect('RightBrace');
    return { kind: 'typeinfo', name, defs, range: span(first, expect('Semi')) };
  }

  // '"' that did not lex as a signature, or a signature in the wrong form
  const badSignature = () =>
  {
    if (at('ColonLessSignature')) fail(peek(1).type === 'Colon' ? "a signature with ':' right after the closing quote, no space" : "':' after the signature");
    if (at('ReferenceSignature')) fail('a signature without (capture): only reference signatures have captures');
    if (at('DoubleQuote')) fail("a signature: hex digits and ? only, '.' only at the start");
  };

  const TOP = ['Signature', 'ReferenceSignature', 'Struct', 'Class', 'GenericCode', 'Typedef', 'TypeInfo', 'External', 'Asm'];

  // Skips to the next ';' or a token that starts a new item.
  function recover(e, starts)
  {
    if (!(e instanceof ParseError)) throw e;
    const t = e.token;
    errors.push({ message: e.message, range: { start: t.start, end: t.type === 'EOF' ? t.start : t.stop } });
    if (p < toks.length && toks[p] === t && !starts.includes(t.type)) p++;
    let depth = 0;
    while (p < toks.length && (depth > 0 || !starts.includes(peek().type)))
    {
      const n = next().type;
      if (n === 'LeftBrace') depth++;
      else if (n === 'RightBrace' && depth > 0) depth--;
      else if (n === 'Semi' && depth === 0) break;
    }
  }

  const items = [];
  while (p < toks.length)
  {
    const s = peek();
    try
    {
      if (at('Signature'))
      {
        next();
        items.push({ kind: 'function', sig: signatureOf(s), ...topFunction(s) });
      }
      else if (at('ReferenceSignature'))
      {
        next();
        const r = expect('Reference', 'reference: a signature with a (capture) is only for reference variables');
        const t = type();
        const name = expect('Name');
        items.push({ kind: 'reference', sig: signatureOf(s), keyword: r, type: t, name, range: span(s, expect('Semi')) });
      }
      else if (at('Struct', 'Class')) items.push(classDecl(s));
      else if (at('GenericCode')) items.push({ kind: 'generic', token: next(), range: span(s, s) });
      else if (at('Typedef'))
      {
        next();
        const t = type();
        const name = expect('Name');
        items.push({ kind: 'typedef', type: t, name, range: span(s, expect('Semi')) });
      }
      else if (at('TypeInfo')) items.push(typeInfo(s));
      else if (at('External'))
      {
        next();
        expect('LeftParen');
        const dll = expect('Name', 'the DLL name');
        expect('Comma');
        const symbol = expect('Name', 'the exported name');
        expect('RightParen');
        items.push({ kind: 'external', dll, symbol, ...topFunction(s), range: span(s, last()) });
      }
      else if (at('Asm'))
      {
        next();
        const name = expect('Name');
        const sig = expect('ColonLessSignature', "a signature without ':'");
        items.push({ kind: 'asm', name, sig: signatureOf(sig), range: span(s, expect('Semi')) });
      }
      else if (isTypeStart())
      {
        const t = type();
        if (at('LeftParen')) items.push(functionPtr(s, t));
        else fail("'(' of a function pointer (functions need a signature before them)");
      }
      else if (at('Reference')) fail('a signature with a (capture) before reference');
      else if (at('Qualifier', 'CallingConvention')) fail('a signature before this function');
      else if (at('ColonLessSignature', 'DoubleQuote')) badSignature();
      else fail('a signature, struct, typedef, TypeInfo, external, asm or {{ }}');
    }
    catch (e)
    {
      recover(e, TOP);
    }
  }
  return { items, errors, tokens: toks };
}

const tokenRange = t => ({ start: t.start, end: t.stop });

module.exports = { parse, tokenize, tokenRange };
