'use strict';
// Tokenizes .zhl text like VS Code does.
const fs = require('fs');
const path = require('path');
const vsctm = require('vscode-textmate');
const oniguruma = require('vscode-oniguruma');

const GRAMMARS = { 'source.zhl': 'zhl.tmLanguage.json', 'source.zhl.repentogon': 'zhl-repentogon.tmLanguage.json' };
const wasm = require.resolve('vscode-oniguruma/release/onig.wasm');

const registry = new vsctm.Registry({
  onigLib: oniguruma.loadWASM(fs.readFileSync(wasm).buffer).then(() => ({
    createOnigScanner: p => new oniguruma.OnigScanner(p),
    createOnigString: s => new oniguruma.OnigString(s),
  })),
  // embedded C++ is not part of test
  loadGrammar: async scope =>
  {
    if (scope === 'source.cpp') return { scopeName: 'source.cpp', patterns: [] };
    if (!GRAMMARS[scope]) return null;
    const file = path.join(__dirname, '..', 'syntaxes', GRAMMARS[scope]);
    return vsctm.parseRawGrammar(fs.readFileSync(file, 'utf8'), file);
  },
});

async function tokenize(text, scope = 'source.zhl')
{
  const grammar = await registry.loadGrammar(scope);
  let state = vsctm.INITIAL;
  return text.split(/\r?\n/).map(line =>
  {
    const r = grammar.tokenizeLine(line, state);
    state = r.ruleStack;
    return r.tokens.map(t => ({ text: line.slice(t.startIndex, t.endIndex), scopes: t.scopes.slice(1) }));
  });
}

module.exports = { tokenize };

if (require.main === module)
{
  tokenize(fs.readFileSync(process.argv[2], 'utf8'), process.argv[3]).then(lines => lines.forEach((toks, i) =>
  {
    console.log(`${i + 1}:`);
    for (const t of toks)
    {
      if (t.text.trim()) console.log(`  ${JSON.stringify(t.text).padEnd(30)} ${t.scopes.join(' ')}`);
    }
  }));
}
