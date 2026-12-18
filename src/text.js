'use strict';
// Helpers for the line under the cursor.

const inStringOrComment = before => (before.match(/"/g) || []).length % 2 === 1 || before.includes('//');

// Word matching `pattern` under the cursor as { text, start, end, before }; null inside a string or a // comment
function wordUnder(line, character, pattern = /[A-Za-z_]\w*/)
{
  const re = new RegExp(pattern.source, 'g');
  let m;
  while ((m = re.exec(line)))
  {
    const start = m.index, end = m.index + m[0].length;
    if (character < start || character > end) continue;
    const before = line.slice(0, start);
    return inStringOrComment(before) ? null : { text: m[0], start, end, before };
  }
  return null;
}

module.exports = { wordUnder };
