'use strict';
// Checks a signature the way the native REPENTOGON sigscanner reads it

const NIBBLE = /[0-9a-fA-F?]/;

function checkSignature(sig, reference)
{
  const out = [];
  const add = (start, end, message, severity = 'error') => out.push({ start, end, message, severity });
  const captures = [];
  let nibbles = 0, open = -1, openNibbles = 0, prev = '';

  for (let i = sig[0] === '.' ? 1 : 0; i < sig.length; i++)
  {
    const c = sig[i];
    if (c === '(' || c === ')')
    {
      if (nibbles % 2) add(i, i + 1, 'Capture boundary inside a byte: SigScan reads it as half of a wildcard');
      if (c === '(')
      {
        if (open >= 0) add(i, i + 1, 'Nested capture: the outer one is lost');
        open = i;
        openNibbles = nibbles;
      }
      else if (open < 0) add(i, i + 1, "')' without '('");
      else
      {
        captures.push({ start: open, end: i + 1, bytes: Math.floor((nibbles - openNibbles) / 2) });
        open = -1;
      }
      continue;
    }
    if (!NIBBLE.test(c)) continue;
    if (nibbles % 2)
    {
      const pair = prev + c;
      if (/^(?:\?[0-9a-fA-F]|[0-9a-fA-F]\?)$/.test(pair)) add(i - 1, i + 1, `Half wildcard '${pair}': the whole byte matches anything`, 'warning');
    }
    prev = c;
    nibbles++;
  }
  if (open >= 0) add(open, open + 1, "Capture without ')'");
  if (nibbles % 2) add(sig.length - 1, sig.length, 'Odd number of hex digits: SigScan drops the last one');
  if (reference && captures.length)
  {
    const first = captures[0];
    if (first.bytes !== 4) add(first.start, first.end, `reference copies the whole capture into a 4 byte pointer, this one has ${first.bytes} bytes`, first.bytes > 4 ? 'error' : 'warning');
    for (const c of captures.slice(1))
    {
      add(c.start, c.end, 'Only the first capture is used', 'warning');
    }
  }
  return out;
}

module.exports = { checkSignature };
