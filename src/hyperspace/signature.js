'use strict';
// Checks a signature the way the native FTL: Hyperspace sigscanner reads it

const MODIFIERS = '.!~^*>';
const isNibble = c => /[0-9a-fA-F?]/.test(c);

function checkAlternative(text, base, out)
{
  const err = (start, end, message, severity = 'error') => out.push({ start: base + start, end: base + end, message, severity });

  if (text[0] === '@')
  {
    const m = /^@([0-9a-fA-F]+)(?:\+(\d+))?/.exec(text);
    if (!m) err(0, Math.max(1, text.length), "'@' needs a hex address, '@0' for an unknown function");
    else if (m[0].length < text.length) err(m[0].length, text.length, "Nothing may follow '@address+N'");
    return;
  }

  let pending = -1, capture = -1;
  for (let i = 0; i < text.length; i++)
  {
    let c = text[i];
    if (c === '\\' && text[i + 1] === '?') c = text[++i];
    if (isNibble(c))
    {
      pending = pending < 0 ? i : -1;
      continue;
    }
    if (pending >= 0)
    {
      err(pending, i + 1, `'${c}' splits a byte: the scanner reads it as the second hex digit`);
      pending = -1;
    }
    if (MODIFIERS.includes(c)) continue;
    if (c === '#')
    {
      if (text[i + 1] !== '[') continue;
      const m = /^\[(\d+)\]/.exec(text.slice(i + 1));
      if (m) i += m[0].length;
      else err(i, i + 2, "'#[' needs a slot number and ']'");
      continue;
    }
    if (c === '(')
    {
      if (capture >= 0) err(i, i + 1, 'Captures cannot be nested');
      else capture = i;
      continue;
    }
    if (c === ')')
    {
      if (capture < 0) err(i, i + 1, "')' without '('");
      else if (i === capture + 1) err(capture, i + 1, 'Empty capture', 'warning');
      capture = -1;
      continue;
    }
    if (c === '@') err(i, i + 1, "'@' is only allowed at the start of a pattern");
    else if (/\s/.test(c)) err(i, i + 1, 'Whitespace is read as a wildcard nibble');
    else err(i, i + 1, `'${c}' is not part of the signature syntax`);
  }
  if (pending >= 0) err(pending, pending + 1, 'Odd number of hex digits: the scanner ignores the last one');
  if (capture >= 0) err(capture, capture + 1, "'(' is not closed");
}

function checkSignature(sig)
{
  const out = [];
  let base = 0;
  for (const alt of sig.split('|'))
  {
    checkAlternative(alt, base, out);
    base += alt.length + 1;
  }
  return out;
}

module.exports = { checkSignature };
