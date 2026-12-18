'use strict';
// Paths and positions in the REPENTOGON fixtures.
const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, '..', 'fixtures', 'repentogon', 'libzhl', 'functions');
const fixture = name => path.join(dir, name);
const read = name => fs.readFileSync(fixture(name), 'utf8');
const scratch = fixture('Scratch.zhl');

// position of the n-th `word` in `text`
function at(text, word, n = 0)
{
  const lines = text.split('\n');
  let seen = 0;
  for (let line = 0; line < lines.length; line++)
  {
    let i = -1;
    while ((i = lines[line].indexOf(word, i + 1)) >= 0)
    {
      if (seen++ === n) return { line, character: i + 1 };
    }
  }
  throw new Error(`no ${word} #${n}`);
}

module.exports = { dir, fixture, read, scratch, at };
