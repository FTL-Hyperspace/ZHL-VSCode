'use strict';
// activate() against a minimal stand-in of the vscode API
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const Module = require('module');

class Range
{
  constructor(a, b, c, d)
  {
    this.start = { line: a, character: b };
    this.end = { line: c, character: d };
  }
}

// class that stores its constructor arguments under these names
function record(...names)
{
  return class
  {
    constructor(...values)
    {
      names.forEach((name, i) => (this[name] = values[i]));
    }
  };
}

class MarkdownString
{
  constructor(value = '')
  {
    this.value = value;
  }

  appendMarkdown(text)
  {
    this.value += text;
  }

  appendCodeblock(text)
  {
    this.value += text;
  }
}

const registered = {};
const diagnostics = new Map();
const vscode = {
  Range,
  Uri: { file: f => ({ scheme: 'file', fsPath: f }) },
  SymbolKind: { Class: 4, Struct: 22, Enum: 9, Interface: 10, Namespace: 2, Method: 5, Function: 11, Variable: 12, Field: 7, TypeParameter: 25, Constant: 13 },
  DiagnosticSeverity: { Error: 0, Warning: 1 },
  Diagnostic: record('range', 'message', 'severity'),
  DocumentSymbol: record('name', 'detail', 'kind', 'range', 'selectionRange'),
  MarkdownString,
  CompletionItemKind: { Keyword: 13, Function: 2, Method: 1, Field: 4, Struct: 21, Constant: 20, Variable: 5 },
  CompletionItem: record('label', 'kind'),
  Hover: record('contents', 'range'),
  commands: { executeCommand: async () => [] },
  languages: {
    createDiagnosticCollection: () => ({ set: (u, d) => diagnostics.set(u.fsPath, d), delete: u => diagnostics.delete(u.fsPath), dispose() {} }),
    registerDefinitionProvider: (s, p) => (registered.definition = p),
    registerHoverProvider: (s, p) => (registered.hover = p),
    registerDocumentSymbolProvider: (s, p) => (registered.symbols = p),
    registerCompletionItemProvider: (s, p) => (registered.completion = p),
    setTextDocumentLanguage: (d, id) => (registered.language = [d, id]),
  },
  workspace: {
    textDocuments: [],
    getConfiguration: () => ({ get: (k, d) => d }),
    onDidOpenTextDocument: () => {}, onDidChangeTextDocument: () => {}, onDidCloseTextDocument: () => {}, onDidChangeConfiguration: () => {}, onDidSaveTextDocument: () => {},
  },
};

const load = Module._load;
Module._load = function (request, ...rest)
{
  return request === 'vscode' ? vscode : load.call(this, request, ...rest);
};

const file = path.join(__dirname, 'fixtures', 'hyperspace', 'libzhlgen', 'test', 'functions', 'ELF_amd64', '1.6.13', 'Foo.zhl');
const text = require('fs').readFileSync(file, 'utf8') + '\n".f3c":\nvoid f();\n';
const lines = text.split('\n');
const doc = { languageId: 'zhl', uri: { scheme: 'file', fsPath: file, toString: () => file }, getText: () => text, lineAt: l => ({ text: lines[l] }) };

test('activate registers the providers', async () =>
{
  vscode.workspace.textDocuments = [doc];
  require('../src/extension').activate({ subscriptions: [] });
  assert.deepStrictEqual(diagnostics.get(file).map(d => d.message), ['Odd number of hex digits: the scanner ignores the last one']);
  const syms = registered.symbols.provideDocumentSymbols(doc);
  assert.strictEqual(syms[0].name, 'Foo');
  const hover = registered.hover.provideHover(doc, { line: 6, character: 2 });
  assert.match(hover.contents.value, /Caller cleans the stack/);
  const def = await registered.definition.provideDefinition(doc, { line: 6, character: lines[6].indexOf('OnLoop') });
  assert.match(def[0].targetUri.fsPath, /FTLGameELF64\.h$/);
  const items = registered.completion.provideCompletionItems(doc, { line: 6, character: lines[6].indexOf('OnLoop') });
  assert.ok(items.some(i => i.label === 'OnLoop' && i.kind === 1));
});

test('REPENTOGON documents use their own providers', async () =>
{
  const rfile = path.join(__dirname, 'fixtures', 'repentogon', 'libzhl', 'functions', 'EntityBomb.zhl');
  const rtext = require('fs').readFileSync(rfile, 'utf8') + '\n"5":\nvoid Entity_Bomb::f();\n';
  const rlines = rtext.split('\n');
  const rdoc = { languageId: 'zhl-repentogon', uri: { scheme: 'file', fsPath: rfile, toString: () => rfile }, getText: () => rtext, lineAt: l => ({ text: rlines[l] }) };
  vscode.workspace.textDocuments = [rdoc];
  require('../src/extension').activate({ subscriptions: [] });
  assert.deepStrictEqual(diagnostics.get(rfile).map(d => d.message), ['Odd number of hex digits: SigScan drops the last one']);
  const syms = registered.symbols.provideDocumentSymbols(rdoc);
  assert.deepStrictEqual(syms.map(s => s.name), ['Entity_Bomb', 'Entity_Bomb::f']);
  const line = rlines.findIndex(l => l.includes('void Update'));
  const hover = registered.hover.provideHover(rdoc, { line, character: rlines[line].indexOf('Update') });
  assert.match(hover.contents.value, /void Update\(\);\*Entity\.zhl:18\*/);
  const def = await registered.definition.provideDefinition(rdoc, { line, character: rlines[line].indexOf('Update') });
  assert.match(def[0].targetUri.fsPath, /Entity\.zhl$/);
  const items = registered.completion.provideCompletionItems(rdoc, { line: rlines.length - 2, character: rlines[rlines.length - 2].indexOf('f()') });
  assert.ok(items.some(i => i.label === '_parent' && i.kind === 4));
});

test('libzhl/functions without ExtraTypes is vanilla ZHL', () =>
{
  const vfile = path.join(__dirname, 'fixtures', 'hyperspace', 'libzhlgen', 'test', 'functions', 'ELF_amd64', '1.6.13', 'Foo.zhl');
  const vdoc = { languageId: 'zhl-repentogon', uri: { scheme: 'file', fsPath: vfile, toString: () => vfile }, getText: () => '' };
  registered.language = null;
  vscode.workspace.textDocuments = [vdoc];
  require('../src/extension').activate({ subscriptions: [] });
  assert.deepStrictEqual(registered.language, [vdoc, 'zhl']);
});
