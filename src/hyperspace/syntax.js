'use strict';
// Word lists for the FTL: Hyperspace zhl syntax

const ZHL_KEYWORDS = ['declare', 'override', 'noHook', 'redirect', 'reference', 'instruction', 'offsetVariable', 'vtable', 'noop', 'cleanup'];
const CPP_MODIFIERS = ['virtual', 'static', 'const', 'unsigned', 'signed', 'volatile'];
const REDIRECT_MODES = ['funcMode', 'sigMode', 'relMode'];
const CALLING_CONVENTIONS = ['__amd64', '__thiscall', '__cdecl', '__stdcall', '__fastcall', '__vectorcall', '__regparm1', '__regparm2', '__regparm3'];
const DIRECTIVES = ['if', 'ifdef', 'ifndef', 'elif', 'elifdef', 'elifndef', 'else', 'endif'];
const PRIMITIVES = ['void', 'bool', 'char', 'wchar_t', 'short', 'int', 'long', 'float', 'double', 'auto', 'size_t', 'ssize_t', 'uintptr_t', 'intptr_t', 'int8_t', 'int16_t', 'int32_t', 'int64_t', 'uint8_t', 'uint16_t', 'uint32_t', 'uint64_t'];
const REGISTER = '[er]?(?:ax|bx|cx|dx|si|di|bp|sp)|r(?:[89]|1[0-5])[dwb]?|[abcd][lh]|[xy]mm(?:[0-9]|1[0-5])|st[0-7]?';

module.exports = { ZHL_KEYWORDS, CPP_MODIFIERS, REDIRECT_MODES, CALLING_CONVENTIONS, DIRECTIVES, PRIMITIVES, REGISTER };
