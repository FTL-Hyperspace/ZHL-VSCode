'use strict';
// Syntax check for preprocessor, same as in libzhlgen/lua/ppexpr.lua.

const BINARY = ['|', '^', '&', '==', '!=', '<', '<=', '>', '>=', '<<', '>>', '+', '-', '*', '/', '%', '&&', '||'];

function tokenize(expr)
{
  const tokens = [];
  const re = /\s+|([A-Za-z_]\w*)|(\d\w*)|(<<|>>|<=|>=|==|!=|&&|\|\||[()!~*/%+\-<>&|^?:])|(.)/gy;
  let m;
  while ((m = re.exec(expr)))
  {
    if (m[1]) tokens.push({ kind: 'name', value: m[1] });
    else if (m[2])
    {
      const digits = m[2].replace(/[uUlL]+$/, '');
      if (!/^(?:0[xX][0-9a-fA-F]+|0[bB][01]+|0[0-7]*|[1-9]\d*)$/.test(digits)) throw new Error(`bad number '${m[2]}'`);
      tokens.push({ kind: 'num' });
    }
    else if (m[3]) tokens.push({ kind: 'op', value: m[3] });
    else if (m[4]) throw new Error(`unexpected '${m[4]}'`);
  }
  return tokens;
}

function check(expr)
{
  let tokens;
  try
  {
    tokens = tokenize(expr);
  }
  catch (e)
  {
    return e.message;
  }
  let pos = 0;
  const peek = () => tokens[pos];
  const isOp = v => peek() && peek().kind === 'op' && peek().value === v;
  const take = v =>
  {
    const t = tokens[pos];
    if (!t || (v && t.value !== v)) throw new Error(v ? `expected '${v}'` : 'unexpected end');
    pos++;
    return t;
  };
  function primary()
  {
    const t = take();
    if (t.kind === 'num') return;
    if (t.kind === 'op')
    {
      if (t.value === '(')
      {
        conditional();
        take(')');
        return;
      }
      if ('!~-+'.includes(t.value) && t.value.length === 1)
      {
        primary();
        return;
      }
      throw new Error(`unexpected '${t.value}'`);
    }
    if (t.value === 'defined')
    {
      const paren = isOp('(');
      if (paren) take('(');
      const name = take();
      if (name.kind !== 'name') throw new Error('defined needs a name');
      if (paren) take(')');
    }
  }
  function binary()
  {
    primary();
    while (peek() && peek().kind === 'op' && BINARY.includes(peek().value))
    {
      pos++;
      primary();
    }
  }
  function conditional()
  {
    binary();
    if (!isOp('?')) return;
    pos++;
    conditional();
    take(':');
    conditional();
  }
  try
  {
    if (!tokens.length) return 'empty condition';
    conditional();
    if (pos < tokens.length) return `unexpected '${tokens[pos].value || 'number'}'`;
  }
  catch (e)
  {
    return e.message;
  }
  return null;
}

module.exports = { check };
