'use strict';
// ZHL_CORPUS=<FTL-Hyperspace checkout> npm test: every line the grammar marks invalid must have a diagnostic.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { tokenize } = require('./tokenize');
const { diagnose } = require('../src/diagnostics');
const { symbols } = require('../src/symbols');

const root = process.env.ZHL_CORPUS;

function walk(dir, out = [])
{
  for (const f of fs.readdirSync(dir))
  {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) walk(p, out);
    else if (f.endsWith('.zhl')) out.push(p);
  }
  return out;
}

test('corpus', { skip: !root && 'set ZHL_CORPUS to an FTL Hyperspace checkout' }, async () =>
{
  const files = walk(path.join(root, 'libzhlgen', 'test', 'functions'));
  assert.ok(files.length > 0);
  const report = [];
  for (const file of files)
  {
    const text = fs.readFileSync(file, 'utf8');
    const errors = new Set(diagnose(text).filter(d => d.severity === 'error').map(d => d.range.start.line));
    symbols(text);
    (await tokenize(text)).forEach((tokens, line) =>
    {
      if (tokens.some(t => t.scopes.some(s => s.startsWith('invalid'))) && !errors.has(line))
      {
        report.push(`${path.relative(root, file)}:${line + 1} highlighted as invalid without a diagnostic`);
      }
    });
    for (const line of errors)
    {
      report.push(`${path.relative(root, file)}:${line + 1} ${diagnose(text).find(d => d.range.start.line === line).message}`);
    }
  }
  if (report.length) console.log(report.join('\n'));
  assert.ok(!report.some(r => r.includes('without a diagnostic')));
});
