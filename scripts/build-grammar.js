'use strict';
// Writes syntaxes/zhl.tmLanguage.json from scripts/grammar.js; --check fails if it is out of date.
const fs = require('fs');
const path = require('path');

const out = path.join(__dirname, '..', 'syntaxes', 'zhl.tmLanguage.json');
const json = JSON.stringify(require('./grammar'), null, 2) + '\n';

if (process.argv.includes('--check'))
{
  if (!fs.existsSync(out) || fs.readFileSync(out, 'utf8') !== json)
  {
    console.error('syntaxes/zhl.tmLanguage.json is out of date, run npm run build');
    process.exit(1);
  }
}
else
{
  fs.writeFileSync(out, json);
}
