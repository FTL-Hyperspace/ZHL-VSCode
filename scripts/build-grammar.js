'use strict';
// Writes the syntaxes/*.tmLanguage.json files from their scripts; --check fails if one is out of date.
const fs = require('fs');
const path = require('path');

const GRAMMARS = { 'zhl.tmLanguage.json': './grammar-hyperspace', 'zhl-repentogon.tmLanguage.json': './grammar-repentogon' };
const check = process.argv.includes('--check');

for (const [file, source] of Object.entries(GRAMMARS))
{
  const out = path.join(__dirname, '..', 'syntaxes', file);
  const json = JSON.stringify(require(source), null, 2) + '\n';
  if (!check)
  {
    fs.writeFileSync(out, json);
  }
  else if (!fs.existsSync(out) || fs.readFileSync(out, 'utf8') !== json)
  {
    console.error(`syntaxes/${file} is out of date, run npm run build`);
    process.exit(1);
  }
}
