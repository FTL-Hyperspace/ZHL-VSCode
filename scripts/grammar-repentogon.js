'use strict';
// Source of syntaxes/zhl-repentogon.tmLanguage.json, built by scripts/build-grammar.js.
// Shares comments, {{ }} blocks, types and literals with the FTL Hyperspace grammar.

const S = require('../src/repentogon/syntax');
const base = require('./grammar-hyperspace').repository;
const r = String.raw;

const words = list => r`\b(?:` + list.join('|') + r`)\b`;
const ID = r`[A-Za-z_]\w*`;
const SCOPE = r`(?:${ID}\s*::\s*)*`;
const NUMBER = r`0x[0-9a-fA-F]+|\d+`;
const scopeChain = { patterns: [{ include: '#scope-chain' }] };
const NOT_NAME = r`(?!(?:${[...S.SIMPLE_TYPES, 'const'].join('|')})\b)`;
const FPTR_OPEN = r`\(\s*(?:(?:${S.CALLING_CONVENTIONS.join('|')})\s*)?${SCOPE}\*`;

module.exports = {
  $schema: 'https://raw.githubusercontent.com/martinring/tmlanguage/master/tmlanguage.json',
  name: 'ZHL (REPENTOGON)',
  scopeName: 'source.zhl.repentogon',
  patterns: [
    { include: '#comments' },
    { include: '#cpp-inline' },
    { include: '#cpp-block' },
    { include: '#cpp-block-end' },
    { include: '#directive' },
    { include: '#declaration' },
  ],
  repository: {
    comments: base.comments,
    'cpp-inline': base['cpp-inline'],
    'cpp-block': base['cpp-block'],
    'cpp-block-end': base['cpp-block-end'],
    directive: {
      comment: 'libzhlgen has no preprocessor, only inside {{ }}',
      match: r`^\s*(#\s*\w*)`,
      captures: { 1: { name: 'invalid.illegal.directive.zhl' } },
    },
    declaration: {
      patterns: [
        { include: '#comments' },
        { include: '#signature' },
        { include: '#struct-header' },
        { include: '#typeinfo' },
        { include: '#typedef' },
        { include: '#asm' },
        { include: '#external' },
        { include: '#struct-size' },
        { include: '#field' },
        { include: '#offset' },
        { include: '#keywords' },
        { include: '#function-pointer' },
        { include: '#operator-name' },
        { include: '#function-name' },
        { include: '#parameters' },
        { include: '#variable-name' },
        { include: '#types' },
        { include: '#numbers' },
        { include: '#punctuation' },
      ],
    },

    // signatures
    signature: {
      name: 'meta.signature.zhl',
      begin: r`(")(\.)?`,
      end: r`(")\s*(:)?|$`,
      beginCaptures: {
        1: { name: 'string.quoted.double.signature.zhl punctuation.definition.string.begin.zhl' },
        2: { name: 'string.quoted.double.signature.zhl constant.other.placeholder.chain.zhl' },
      },
      endCaptures: {
        1: { name: 'string.quoted.double.signature.zhl punctuation.definition.string.end.zhl' },
        2: { name: 'punctuation.separator.signature.zhl' },
      },
      contentName: 'string.quoted.double.signature.zhl',
      patterns: [
        { name: 'constant.other.placeholder.capture.begin.zhl', match: r`\(` },
        { name: 'constant.other.placeholder.capture.end.zhl', match: r`\)` },
        { name: 'string.quoted.double.hex.zhl', match: '[0-9a-fA-F]{2}' },
        { name: 'constant.character.escape.wildcard.zhl', match: r`[0-9a-fA-F?]{2}` },
        { name: 'invalid.illegal.odd-nibble.zhl', match: r`[0-9a-fA-F?]` },
        { name: 'invalid.illegal.character.zhl', match: r`[^"]` },
      ],
    },

    // declarations
    'struct-header': {
      name: 'meta.struct.zhl',
      begin: r`\b(struct|class)\s+(${ID})`,
      end: r`(?=\{)|(;)`,
      beginCaptures: {
        1: { name: 'storage.type.struct.zhl' },
        2: { name: 'entity.name.type.struct.zhl' },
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
            { name: 'entity.name.type.zhl', match: ID },
          ],
        },
        { name: 'storage.modifier.access.zhl', match: words(S.VISIBILITY) },
        { name: 'punctuation.separator.inheritance.zhl', match: r`:(?!:)` },
        { name: 'punctuation.separator.comma.zhl', match: ',' },
        { include: '#scope-chain' },
      ],
    },
    'struct-size': {
      match: r`(\})\s*(:)\s*(${NUMBER})\b`,
      captures: {
        1: { name: 'punctuation.section.block.end.zhl' },
        2: { name: 'punctuation.separator.size.zhl' },
        3: { name: 'constant.numeric.size.zhl' },
      },
    },
    typeinfo: {
      match: r`\b(TypeInfo)\s+(${ID})`,
      captures: {
        1: { name: 'storage.type.typeinfo.zhl' },
        2: { name: 'entity.name.type.zhl' },
      },
    },
    typedef: {
      begin: r`\btypedef\b`, end: ';',
      beginCaptures: { 0: { name: 'storage.type.typedef.zhl' } },
      endCaptures: { 0: { name: 'punctuation.terminator.statement.zhl' } },
      patterns: [
        { include: '#comments' },
        { name: 'entity.name.type.typedef.zhl', match: r`${ID}(?=\s*;)` },
        { include: '#types' },
        { include: '#punctuation' },
      ],
    },
    asm: {
      match: r`\b(asm)\s+(${ID})`,
      captures: {
        1: { name: 'storage.modifier.zhl' },
        2: { name: 'entity.name.function.asm.zhl' },
      },
    },
    external: {
      match: r`\b(external)\s*(\()\s*(${ID})\s*(,)\s*(${ID})\s*(\))`,
      captures: {
        1: { name: 'storage.modifier.zhl' },
        2: { name: 'punctuation.section.parens.begin.zhl' },
        3: { name: 'entity.name.namespace.dll.zhl' },
        4: { name: 'punctuation.separator.comma.zhl' },
        5: { name: 'entity.name.function.export.zhl' },
        6: { name: 'punctuation.section.parens.end.zhl' },
      },
    },
    field: {
      comment: 'name[N] : offset',
      match: r`(${ID})\s*(?:(\[)\s*(${NUMBER})\s*(\]))?\s*(:)(?!:)\s*(${NUMBER})\b`,
      captures: {
        1: { name: 'variable.other.member.zhl' },
        2: { name: 'punctuation.section.brackets.zhl' },
        3: { name: 'constant.numeric.zhl' },
        4: { name: 'punctuation.section.brackets.zhl' },
        5: { name: 'punctuation.separator.offset.zhl' },
        6: { name: 'constant.numeric.offset.zhl' },
      },
    },
    offset: {
      comment: 'offset of a function pointer field',
      match: r`(?<=\))\s*(:)\s*(${NUMBER})\b`,
      captures: {
        1: { name: 'punctuation.separator.offset.zhl' },
        2: { name: 'constant.numeric.offset.zhl' },
      },
    },
    keywords: {
      patterns: [
        { name: 'storage.type.struct.zhl', match: words(['struct', 'class']) },
        { name: 'storage.type.typeinfo.zhl', match: words(['TypeInfo', 'typedef']) },
        { name: 'keyword.other.typeinfo.zhl', match: words(S.TYPEINFO_KEYS) },
        { name: 'storage.modifier.zhl', match: words([...S.ZHL_KEYWORDS, ...S.QUALIFIERS].filter(w => w !== 'TypeInfo' && w !== 'typedef')) },
        { name: 'storage.modifier.calling-convention.zhl', match: words(S.CALLING_CONVENTIONS) },
        { name: 'storage.modifier.access.zhl', match: words(S.VISIBILITY) },
        { name: 'storage.modifier.zhl', match: words(['const', 'unsigned', 'signed']) },
      ],
    },
    'function-pointer': {
      comment: 'Type (__cdecl *name)(args) or Type (Class::*name)(args)',
      match: r`(\()\s*(?:(${S.CALLING_CONVENTIONS.join('|')})\s*)?(${SCOPE})(\*+)\s*(${ID})\s*(\))`,
      captures: {
        1: { name: 'punctuation.section.parens.begin.zhl' },
        2: { name: 'storage.modifier.calling-convention.zhl' },
        3: scopeChain,
        4: { name: 'storage.modifier.pointer.zhl' },
        5: { name: 'variable.other.member.zhl' },
        6: { name: 'punctuation.section.parens.end.zhl' },
      },
    },
    'operator-name': {
      match: r`(${SCOPE})(operator\s*(?:[-+*/]=?|==?))\s*(?=\()`,
      captures: { 1: scopeChain, 2: { name: 'entity.name.function.operator.zhl' } },
    },
    'function-name': {
      match: r`(${SCOPE})${NOT_NAME}(${ID})\s*(?=\()(?!${FPTR_OPEN})`,
      captures: { 1: scopeChain, 2: { name: 'entity.name.function.zhl' } },
    },
    parameters: {
      name: 'meta.parameters.zhl',
      begin: r`\(`, end: r`\)`,
      beginCaptures: { 0: { name: 'punctuation.section.parameters.begin.zhl' } },
      endCaptures: { 0: { name: 'punctuation.section.parameters.end.zhl' } },
      patterns: [
        { include: '#comments' },
        { include: '#keywords' },
        { include: '#register' },
        {
          comment: 'parameter name: identifier after a type, before , ) [ or a register',
          match: r`(?<=[\w>]\s|[*&])\s*(?!(?:${S.SIMPLE_TYPES.join('|')}|const)\b)(${ID})(?=\s*(?:<\w+>\s*)?(?:[,)]|\[))`,
          captures: { 1: { patterns: [{ name: 'variable.language.this.zhl', match: r`\bthis\b` }, { name: 'variable.parameter.zhl', match: '.+' }] } },
        },
        { include: '#types' },
        { include: '#numbers' },
        { include: '#punctuation' },
      ],
    },
    register: {
      match: r`(<)\s*(${S.REGISTERS.join('|')})\s*(>)`,
      captures: {
        1: { name: 'punctuation.definition.register.begin.zhl' },
        2: { name: 'variable.language.register.zhl' },
        3: { name: 'punctuation.definition.register.end.zhl' },
      },
    },
    'variable-name': {
      match: r`${NOT_NAME}(${ID})\s*(?=;)`,
      captures: { 1: { name: 'variable.other.zhl' } },
    },
    'scope-chain': base['scope-chain'],
    types: base.types,
    numbers: base.numbers,
    punctuation: {
      patterns: [
        { name: 'punctuation.section.block.begin.zhl', match: r`\{` },
        { name: 'punctuation.section.block.end.zhl', match: r`\}` },
        ...base.punctuation.patterns,
      ],
    },
  },
};
