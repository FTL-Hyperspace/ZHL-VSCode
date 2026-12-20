'use strict';
const fs = require('fs');
const path = require('path');
const vscode = require('vscode');
const { resolveDefinition } = require('./hyperspace/resolve');
const { docAt } = require('./hyperspace/docs');
const { diagnose } = require('./hyperspace/diagnostics');
const { symbols } = require('./hyperspace/symbols');
const { complete } = require('./hyperspace/completion');
const rgon = {
  resolve: require('./repentogon/resolve').resolve,
  docAt: require('./repentogon/docs').docAt,
  diagnose: require('./repentogon/diagnostics').diagnose,
  symbols: require('./repentogon/symbols').symbols,
  complete: require('./repentogon/completion').complete,
};

const LANGUAGES = ['zhl', 'zhl-repentogon'];
const SELECTOR = LANGUAGES.map(language => ({ language }));
const isRepentogon = document => document.languageId === 'zhl-repentogon';
// libzhl/functions without ExtraTypes: vanilla ZHL, not REPENTOGON
const isVanilla = document => document.uri.scheme === 'file' && !fs.existsSync(path.join(path.dirname(document.uri.fsPath), 'ExtraTypes'));
const TYPE_KINDS = new Set([vscode.SymbolKind.Class, vscode.SymbolKind.Struct, vscode.SymbolKind.Enum, vscode.SymbolKind.Interface]);
const SYMBOL_KINDS = {
  struct: vscode.SymbolKind.Struct,
  vtable: vscode.SymbolKind.Namespace,
  method: vscode.SymbolKind.Method,
  function: vscode.SymbolKind.Function,
  variable: vscode.SymbolKind.Variable,
  field: vscode.SymbolKind.Field,
  type: vscode.SymbolKind.TypeParameter,
  constant: vscode.SymbolKind.Constant,
};

const COMPLETION_KINDS = {
  keyword: vscode.CompletionItemKind.Keyword,
  function: vscode.CompletionItemKind.Function,
  method: vscode.CompletionItemKind.Method,
  field: vscode.CompletionItemKind.Field,
  struct: vscode.CompletionItemKind.Struct,
  constant: vscode.CompletionItemKind.Constant,
  register: vscode.CompletionItemKind.Variable,
};

const range = r => new vscode.Range(r.start.line, r.start.character, r.end.line, r.end.character);

// Fallback: workspace symbols of the C/C++ extension
async function workspaceSymbol(word)
{
  let found;
  try
  {
    found = await vscode.commands.executeCommand('vscode.executeWorkspaceSymbolProvider', word.name);
  }
  catch
  {
    return null;
  }
  if (!Array.isArray(found)) return null;
  const exact = found.filter(s => s.name === word.name || s.name.endsWith('::' + word.name));
  const inClass = word.qualifier ? exact.filter(s => s.containerName && s.containerName.split('::').pop() === word.qualifier) : [];
  const pick = inClass[0] || exact.find(s => TYPE_KINDS.has(s.kind)) || exact[0];
  return pick ? pick.location : null;
}

const definitionProvider = {
  async provideDefinition(document, position)
  {
    const { word, location } = isRepentogon(document) ? rgon.resolve(document.uri.fsPath, document.getText(), position.line, position.character) : resolveDefinition(document.uri.fsPath, document.lineAt(position.line).text, position.character, position.line);
    if (!word || word.isParam) return null;
    if (!location) return workspaceSymbol(word);
    const target = new vscode.Range(location.line, location.character, location.line, location.character + word.name.length);
    return [{
      originSelectionRange: new vscode.Range(position.line, word.start, position.line, word.end),
      targetUri: vscode.Uri.file(location.file),
      targetRange: target,
      targetSelectionRange: target,
    }];
  },
};

const hoverProvider = {
  provideHover(document, position)
  {
    if (isRepentogon(document))
    {
      const d = rgon.docAt(document.uri.fsPath, document.getText(), position.line, position.character);
      if (!d) return null;
      const md = new vscode.MarkdownString(d.summary);
      if (d.code)
      {
        md.appendCodeblock(d.code, 'zhl-repentogon');
        md.appendMarkdown(`*${d.where}*`);
      }
      return new vscode.Hover(md, new vscode.Range(position.line, d.start, position.line, d.end));
    }
    const doc = docAt(document.uri.fsPath, document.lineAt(position.line).text, position.character);
    if (!doc) return null;
    const md = new vscode.MarkdownString(doc.summary);
    if (doc.paragraph)
    {
      md.appendMarkdown('\n\n---\n\n');
      md.appendMarkdown(doc.paragraph.comment.map(l => l.replace(/[\\`*_{}[\]<>#|]/g, '\\$&')).join('  \n'));
      if (doc.paragraph.code.length) md.appendCodeblock(doc.paragraph.code.join('\n'), 'zhl');
      md.appendMarkdown(`\n\n*${path.relative(path.dirname(path.dirname(path.dirname(doc.file))), doc.file)}*`);
    }
    return new vscode.Hover(md, new vscode.Range(position.line, doc.start, position.line, doc.end));
  },
};

const symbolProvider = {
  provideDocumentSymbols(document)
  {
    const convert = s =>
    {
      const sym = new vscode.DocumentSymbol(s.name, s.detail, SYMBOL_KINDS[s.kind], range(s.range), range(s.selectionRange));
      sym.children = s.children.map(convert);
      return sym;
    };
    return (isRepentogon(document) ? rgon.symbols(document.uri.fsPath, document.getText()) : symbols(document.getText())).map(convert);
  },
};

const completionProvider = {
  provideCompletionItems(document, position)
  {
    const items = isRepentogon(document) ? rgon.complete(document.uri.fsPath, document.getText(), position.line, position.character) : complete(document.uri.fsPath, document.getText(), position.line, position.character);
    return items.map(i =>
    {
      const item = new vscode.CompletionItem(i.label, COMPLETION_KINDS[i.kind]);
      item.detail = i.detail;
      if (i.documentation) item.documentation = new vscode.MarkdownString(i.documentation);
      return item;
    });
  },
};

function activate(context)
{
  const collection = vscode.languages.createDiagnosticCollection('zhl');
  const timers = new Map();
  const enabled = () => vscode.workspace.getConfiguration('zhl').get('diagnostics.enable', true);

  const update = document =>
  {
    if (!LANGUAGES.includes(document.languageId)) return;
    if (!enabled()) return collection.delete(document.uri);
    const found = isRepentogon(document) ? rgon.diagnose(document.uri.fsPath, document.getText()) : diagnose(document.getText());
    collection.set(document.uri, found.map(d =>
    {
      const diag = new vscode.Diagnostic(range(d.range), d.message, d.severity === 'warning' ? vscode.DiagnosticSeverity.Warning : vscode.DiagnosticSeverity.Error);
      diag.source = 'zhl';
      return diag;
    }));
  };
  const schedule = document =>
  {
    clearTimeout(timers.get(document.uri.toString()));
    timers.set(document.uri.toString(), setTimeout(() => update(document), 250));
  };

  // Once per document, so a language picked by hand stays
  const detected = new Set();
  const open = document =>
  {
    const key = document.uri.toString();
    if (isRepentogon(document) && !detected.has(key))
    {
      detected.add(key);
      if (isVanilla(document)) return vscode.languages.setTextDocumentLanguage(document, 'zhl');
    }
    update(document);
  };

  const subscriptions = context.subscriptions;
  subscriptions.push(collection);
  subscriptions.push(vscode.languages.registerDefinitionProvider(SELECTOR, definitionProvider));
  subscriptions.push(vscode.languages.registerHoverProvider(SELECTOR, hoverProvider));
  subscriptions.push(vscode.languages.registerDocumentSymbolProvider(SELECTOR, symbolProvider));
  subscriptions.push(vscode.languages.registerCompletionItemProvider(SELECTOR, completionProvider, ':', '<', '#', '{', '('));
  subscriptions.push(vscode.workspace.onDidOpenTextDocument(open));
  subscriptions.push(vscode.workspace.onDidSaveTextDocument(saved =>
  {
    if (isRepentogon(saved)) vscode.workspace.textDocuments.filter(d => d !== saved && isRepentogon(d)).forEach(schedule);
  }));
  subscriptions.push(vscode.workspace.onDidChangeTextDocument(e => schedule(e.document)));
  subscriptions.push(vscode.workspace.onDidCloseTextDocument(d => collection.delete(d.uri)));
  subscriptions.push(vscode.workspace.onDidChangeConfiguration(e =>
  {
    if (e.affectsConfiguration('zhl.diagnostics')) vscode.workspace.textDocuments.forEach(update);
  }));
  vscode.workspace.textDocuments.forEach(open);
}

module.exports = { activate, deactivate() {} };
