'use strict';
// Source of syntaxes/zhl.tmLanguage.json, built by scripts/build-grammar.js.
// Scopes follow the C++ grammar so .zhl files look like C++ ones.

const S = require('../src/hyperspace/syntax');
const r = String.raw;

const words = list => r`\b(?:` + list.join('|') + r`)\b`;
const ID = r`[A-Za-z_]\w*`;
// Foo:: / std::vector<int>:: prefix
const SCOPE = r`(?:${ID}(?:<[^()]*?>)?\s*::\s*)*`;
const NIBBLE = r`(?:[0-9a-fA-F]|\\?\?)`;

const scopeChain = { patterns: [{ include: '#scope-chain' }] };

module.exports = {
  $schema: 'https://raw.githubusercontent.com/martinring/tmlanguage/master/tmlanguage.json',
  name: 'ZHL',
  scopeName: 'source.zhl',
  patterns: [
    { include: '#comments' },
    { include: '#preprocessor' },
    { include: '#cpp-inline' },
    { include: '#cpp-block' },
    { include: '#cpp-block-end' },
    { include: '#struct-header' },
    { include: '#signature-line' },
    { include: '#vtable-index' },
    { include: '#statement' },
  ],
  repository: {
    comments: {
      patterns: [
        {
          name: 'comment.block.zhl',
          begin: r`/\*`, end: r`\*/`,
          beginCaptures: { 0: { name: 'punctuation.definition.comment.begin.zhl' } },
          endCaptures: { 0: { name: 'punctuation.definition.comment.end.zhl' } },
        },
        {
          name: 'comment.line.double-slash.zhl',
          begin: '//', end: '$',
          beginCaptures: { 0: { name: 'punctuation.definition.comment.zhl' } },
        },
      ],
    },

    // preprocessor
    preprocessor: {
      patterns: [
        {
          name: 'meta.preprocessor.conditional.zhl',
          begin: r`^\s*((#)\s*(?:if|ifdef|ifndef|elif|elifdef|elifndef|else|endif))\b`,
          end: r`(?=//|/\*)|$`,
          beginCaptures: {
            1: { name: 'keyword.control.directive.conditional.zhl' },
            2: { name: 'punctuation.definition.directive.zhl' },
          },
          patterns: [{ include: '#pp-expression' }],
        },
        {
          comment: '#define, #include … are not supported by libzhlgen',
          match: r`^\s*(#\s*\w*)`,
          captures: { 1: { name: 'invalid.illegal.directive.zhl' } },
        },
      ],
    },
    'pp-expression': {
      patterns: [
        { name: 'keyword.other.defined.zhl', match: r`\bdefined\b` },
        { name: 'constant.numeric.zhl', match: r`\b(?:0[xX][0-9a-fA-F]+|0[bB][01]+|\d+)[uUlL]*\b` },
        { name: 'keyword.operator.logical.zhl', match: r`&&|\|\||!(?!=)` },
        { name: 'keyword.operator.bitwise.shift.zhl', match: r`<<|>>` },
        { name: 'keyword.operator.comparison.zhl', match: r`==|!=|<=|>=|<|>` },
        { name: 'keyword.operator.bitwise.zhl', match: r`[&|^~]` },
        { name: 'keyword.operator.arithmetic.zhl', match: r`[-+*/%]` },
        { name: 'keyword.operator.ternary.zhl', match: r`[?:]` },
        { name: 'punctuation.section.parens.zhl', match: r`[()]` },
        { name: 'entity.name.function.preprocessor.zhl', match: ID },
        { name: 'invalid.illegal.character.zhl', match: r`[^\s]` },
      ],
    },

    // embedded C++
    'cpp-inline': {
      match: r`(\{\{)(.*?)(\}\})\s*(;)?`,
      captures: {
        1: { name: 'punctuation.section.block.begin.zhl' },
        2: { name: 'meta.embedded.block.cpp', patterns: [{ include: 'source.cpp' }] },
        3: { name: 'punctuation.section.block.end.zhl' },
        4: { name: 'punctuation.terminator.statement.zhl' },
      },
    },
    'cpp-block': {
      comment: "'while' ends the block at the }} line even if the C++ grammar left a rule open",
      begin: r`\{\{`,
      while: r`^(?!\s*\}\})`,
      beginCaptures: { 0: { name: 'punctuation.section.block.begin.zhl' } },
      contentName: 'meta.embedded.block.cpp',
      patterns: [{ include: 'source.cpp' }],
    },
    'cpp-block-end': {
      match: r`^\s*(\}\})\s*(;)?`,
      captures: {
        1: { name: 'punctuation.section.block.end.zhl' },
        2: { name: 'punctuation.terminator.statement.zhl' },
      },
    },
    'struct-header': {
      comment: 'struct Name depends (A, B::C) up to {{ or ;, may span lines',
      name: 'meta.struct.zhl',
      begin: r`^\s*(struct|union)\s+(${SCOPE})(${ID})`,
      end: r`(?=\{)|(;)|^(?=\s*["#\[])`,
      beginCaptures: {
        1: { name: 'storage.type.struct.zhl' },
        2: scopeChain,
        3: { name: 'entity.name.type.struct.zhl' },
      },
      endCaptures: { 1: { name: 'punctuation.terminator.statement.zhl' } },
      patterns: [
        { include: '#comments' },
        {
          begin: r`\b(depends)\s*(\()`, end: r`\)`,
          beginCaptures: {
            1: { name: 'storage.modifier.depends.zhl' },
            2: { name: 'punctuation.section.parens.begin.zhl' },
          },
          endCaptures: { 0: { name: 'punctuation.section.parens.end.zhl' } },
          patterns: [
            { include: '#comments' },
            { name: 'punctuation.separator.comma.zhl', match: ',' },
            { include: '#types' },
          ],
        },
      ],
    },

    // signatures
    'signature-line': {
      name: 'meta.signature.zhl',
      begin: r`^\s*(")`,
      end: r`(")\s*(:)?|$`,
      beginCaptures: { 1: { name: 'string.quoted.double.signature.zhl punctuation.definition.string.begin.zhl' } },
      endCaptures: {
        1: { name: 'string.quoted.double.signature.zhl punctuation.definition.string.end.zhl' },
        2: { name: 'punctuation.separator.signature.zhl' },
      },
      contentName: 'string.quoted.double.signature.zhl',
      patterns: [{ include: '#signature-body' }],
    },
    'signature-body': {
      patterns: [
        {
          comment: '@address[+length] at the start of a pattern',
          match: r`(?<=["|])(@)([0-9a-fA-F]+)(?:(\+)(\d+))?([^"|]*)`,
          captures: {
            1: { name: 'constant.other.placeholder.address.zhl' },
            2: { name: 'constant.numeric.hex.address.zhl' },
            3: { name: 'constant.other.placeholder.address.length.zhl' },
            4: { name: 'constant.numeric.decimal.address.length.zhl' },
            5: { name: 'invalid.illegal.after-address.zhl' },
          },
        },
        {
          match: r`(#)(\[)(\d+)(\])`,
          captures: {
            1: { name: 'constant.other.placeholder.vtable.zhl' },
            2: { name: 'constant.other.placeholder.vtable.zhl' },
            3: { name: 'constant.numeric.decimal.vtable.zhl' },
            4: { name: 'constant.other.placeholder.vtable.zhl' },
          },
        },
        { name: 'constant.other.placeholder.vtable.zhl', match: '#' },
        { name: 'keyword.operator.alternative.zhl', match: r`\|` },
        { include: '#signature-modifiers' },
        {
          name: 'meta.capture.zhl',
          begin: r`\(`, end: r`\)|(?=["|])`,
          beginCaptures: { 0: { name: 'constant.other.placeholder.capture.begin.zhl' } },
          endCaptures: { 0: { name: 'constant.other.placeholder.capture.end.zhl' } },
          patterns: [
            { name: 'invalid.illegal.nested-capture.zhl', match: r`[(#@]` },
            { include: '#signature-modifiers' },
            { include: '#signature-bytes' },
          ],
        },
        { include: '#signature-bytes' },
      ],
    },
    'signature-modifiers': {
      patterns: [
        { name: 'constant.other.placeholder.chain.zhl', match: r`\.` },
        { name: 'constant.other.placeholder.no-ret-seek.zhl', match: '!' },
        { name: 'constant.other.placeholder.keep-chain.zhl', match: '~' },
        { name: 'constant.other.placeholder.backward.zhl', match: r`\^` },
        { name: 'constant.other.placeholder.follow-rel32.zhl', match: r`\*` },
        { name: 'constant.other.placeholder.start-offset.zhl', match: '>' },
      ],
    },
    'signature-bytes': {
      patterns: [
        { name: 'string.quoted.double.hex.zhl', match: '[0-9a-fA-F]{2}' },
        { name: 'constant.character.escape.wildcard.zhl', match: NIBBLE + NIBBLE },
        { name: 'invalid.illegal.odd-nibble.zhl', match: NIBBLE },
        { name: 'invalid.illegal.character.zhl', match: r`[^"]` },
      ],
    },
    'vtable-index': {
      match: r`^\s*(\[)\s*(\d+)\s*(\])\s*(:)`,
      captures: {
        1: { name: 'punctuation.definition.vtable-index.begin.zhl' },
        2: { name: 'constant.numeric.decimal.vtable-index.zhl' },
        3: { name: 'punctuation.definition.vtable-index.end.zhl' },
        4: { name: 'punctuation.separator.signature.zhl' },
      },
    },

    // declarations
    statement: {
      patterns: [
        { include: '#comments' },
        { include: '#vtable-declaration' },
        { include: '#redirect-target' },
        { include: '#keywords' },
        { include: '#attribute' },
        { include: '#function-pointer' },
        { include: '#operator-name' },
        { include: '#function-name' },
        { include: '#parameters' },
        { include: '#variable-name' },
        { include: '#types' },
        { include: '#literals' },
        { include: '#punctuation' },
      ],
    },
    keywords: {
      patterns: [
        {
          match: r`\b(redirect)\b(?:\s+(${S.REDIRECT_MODES.join('|')})\b)?`,
          captures: {
            1: { name: 'storage.modifier.zhl' },
            2: { name: 'storage.modifier.redirect-mode.zhl' },
          },
        },
        { name: 'storage.modifier.zhl', match: words(S.ZHL_KEYWORDS) },
        { name: 'storage.modifier.calling-convention.zhl', match: words(S.CALLING_CONVENTIONS) },
        { name: 'storage.modifier.zhl', match: words(S.CPP_MODIFIERS) },
        { name: 'storage.type.struct.zhl', match: words(['struct', 'union', 'class', 'enum', 'namespace']) },
      ],
    },
    'vtable-declaration': {
      match: r`\b(vtable)\s+(${ID})\s*(;)`,
      captures: {
        1: { name: 'storage.modifier.zhl' },
        2: { name: 'variable.other.vtable.zhl' },
        3: { name: 'punctuation.terminator.statement.zhl' },
      },
    },
    'redirect-target': {
      name: 'meta.redirect-target.zhl',
      begin: r`(->)\s*(\{)`, end: r`\}`,
      beginCaptures: {
        1: { name: 'keyword.operator.arrow.zhl' },
        2: { name: 'punctuation.section.braces.begin.zhl' },
      },
      endCaptures: { 0: { name: 'punctuation.section.braces.end.zhl' } },
      patterns: [
        {
          name: 'string.quoted.double.signature.zhl',
          begin: '"', end: '"',
          beginCaptures: { 0: { name: 'punctuation.definition.string.begin.zhl' } },
          endCaptures: { 0: { name: 'punctuation.definition.string.end.zhl' } },
          patterns: [{ include: '#signature-body' }],
        },
        { include: '#numbers' },
        {
          match: r`(${SCOPE})(~?${ID})`,
          captures: { 1: scopeChain, 2: { name: 'entity.name.function.zhl' } },
        },
      ],
    },
    attribute: {
      begin: r`\b(__declspec|__attribute__)\s*(\()`, end: r`\)`,
      beginCaptures: {
        1: { name: 'storage.modifier.zhl' },
        2: { name: 'punctuation.section.parens.begin.zhl' },
      },
      endCaptures: { 0: { name: 'punctuation.section.parens.end.zhl' } },
      patterns: [{ include: '#attribute-parens' }, { include: '#literals' }],
    },
    'attribute-parens': {
      begin: r`\(`, end: r`\)`,
      patterns: [{ include: '#attribute-parens' }, { include: '#literals' }],
    },
    'function-pointer': {
      comment: 'Type (__cdecl *name)(args)',
      match: r`(\()\s*(?:(${S.CALLING_CONVENTIONS.join('|')}|${ID})\s*)?([*&]+)\s*(${ID})\s*(\))`,
      captures: {
        1: { name: 'punctuation.section.parens.begin.zhl' },
        2: { name: 'storage.modifier.calling-convention.zhl' },
        3: { name: 'storage.modifier.pointer.zhl' },
        4: { name: 'variable.other.zhl' },
        5: { name: 'punctuation.section.parens.end.zhl' },
      },
    },
    'operator-name': {
      match: r`(${SCOPE})(operator\s*(?:\(\)|\[\]|[-+*/%^&|~!=<>]+))\s*(?=\()`,
      captures: { 1: scopeChain, 2: { name: 'entity.name.function.operator.zhl' } },
    },
    'function-name': {
      comment: 'Class::method( / func<esi>( / Class::func<T>(',
      match: r`(${SCOPE})(~?${ID})\s*(?:(<)(${S.REGISTER})(>)|(<[^()]*?>))?\s*(?=\()`,
      captures: {
        1: scopeChain,
        2: { name: 'entity.name.function.zhl' },
        3: { name: 'punctuation.definition.register.begin.zhl' },
        4: { name: 'variable.language.register.zhl' },
        5: { name: 'punctuation.definition.register.end.zhl' },
        6: scopeChain,
      },
    },
    parameters: {
      name: 'meta.parameters.zhl',
      begin: r`\(`, end: r`\)`,
      beginCaptures: { 0: { name: 'punctuation.section.parameters.begin.zhl' } },
      endCaptures: { 0: { name: 'punctuation.section.parameters.end.zhl' } },
      patterns: [
        { include: '#comments' },
        { include: '#keywords' },
        { include: '#function-pointer' },
        { include: '#register' },
        { include: '#parameters' },
        {
          comment: 'parameter name: identifier after a type, before , ) = [ or a register',
          match: r`(?<=[\w>]\s|[*&])\s*(?!(?:${S.PRIMITIVES.join('|')}|const)\b)(${ID})(?=\s*(?:<\w+>\s*)?(?:[,)=]|\[))`,
          captures: { 1: { patterns: [{ name: 'variable.language.this.zhl', match: r`\bthis\b` }, { name: 'variable.parameter.zhl', match: '.+' }] } },
        },
        { include: '#types' },
        { include: '#literals' },
        { include: '#punctuation' },
      ],
    },
    register: {
      match: r`(<)(${S.REGISTER})(>)`,
      captures: {
        1: { name: 'punctuation.definition.register.begin.zhl' },
        2: { name: 'variable.language.register.zhl' },
        3: { name: 'punctuation.definition.register.end.zhl' },
      },
    },
    'variable-name': {
      match: r`(${SCOPE})(${ID})\s*(?=(?:\[\s*\w*\s*\]\s*)?;)`,
      captures: { 1: scopeChain, 2: { name: 'variable.other.zhl' } },
    },
    'scope-chain': {
      patterns: [
        { name: 'punctuation.separator.scope-resolution.zhl', match: '::' },
        { name: 'punctuation.section.angle-brackets.zhl', match: '[<>]' },
        { name: 'punctuation.separator.comma.zhl', match: ',' },
        { include: '#types' },
      ],
    },
    types: {
      patterns: [
        { name: 'storage.type.built-in.primitive.zhl', match: words(S.PRIMITIVES) },
        { include: '#keywords' },
        {
          match: r`(${ID})\s*(::)`,
          captures: {
            1: { name: 'entity.name.scope-resolution.zhl' },
            2: { name: 'punctuation.separator.scope-resolution.zhl' },
          },
        },
        { name: 'entity.name.type.zhl', match: ID },
        { name: 'punctuation.section.angle-brackets.zhl', match: '[<>]' },
      ],
    },
    numbers: {
      patterns: [
        { name: 'constant.numeric.hex.zhl', match: r`-?\b0[xX][0-9a-fA-F]+\b` },
        { name: 'constant.numeric.decimal.zhl', match: r`-?\b\d+(?:\.\d+)?f?\b` },
      ],
    },
    literals: {
      patterns: [
        { name: 'constant.language.zhl', match: words(['true', 'false', 'nullptr', 'NULL']) },
        { include: '#numbers' },
        {
          name: 'string.quoted.double.zhl',
          begin: '"', end: '"',
          patterns: [{ name: 'constant.character.escape.zhl', match: r`\\.` }],
        },
        {
          name: 'string.quoted.single.zhl',
          match: r`'(?:\\.|[^'\\])'`,
        },
      ],
    },
    punctuation: {
      patterns: [
        { name: 'punctuation.terminator.statement.zhl', match: ';' },
        { name: 'punctuation.separator.comma.zhl', match: ',' },
        { name: 'storage.modifier.pointer.zhl', match: r`\*` },
        { name: 'storage.modifier.reference.zhl', match: '&' },
        { name: 'keyword.operator.assignment.zhl', match: '=' },
        { name: 'punctuation.section.brackets.zhl', match: r`[\[\]]` },
        { name: 'punctuation.separator.scope-resolution.zhl', match: '::' },
      ],
    },
  },
};
