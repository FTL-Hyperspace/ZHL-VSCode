'use strict';
// Word lists for the REPENTOGON zhl syntax

const QUALIFIERS = ['cleanup', 'static', 'virtual', 'debug', 'nohook', '__declspec'];
const CALLING_CONVENTIONS = ['__thiscall', '__cdecl', '__stdcall', '__fastcall', '__x86_64', '__x86_64_output'];
const REGISTERS = ['eax', 'ebx', 'ecx', 'edx', 'esi', 'edi', 'esp', 'ebp', 'xmm0', 'xmm1', 'xmm2', 'xmm3', 'xmm4', 'xmm5', 'xmm6', 'xmm7'];
const ZHL_KEYWORDS = ['reference', 'depends', 'external', 'asm', 'typedef', 'TypeInfo', '__vtable', 'skip', 'pure', 'override'];
const TYPEINFO_KEYS = ['Size', 'Synonym', 'Align'];
const VISIBILITY = ['public', 'private', 'protected'];
const SIMPLE_TYPES = ['void', 'bool', 'char', 'short', 'int', 'long', 'float', 'double', 'unsigned', 'signed'];

module.exports = { QUALIFIERS, CALLING_CONVENTIONS, REGISTERS, ZHL_KEYWORDS, TYPEINFO_KEYS, VISIBILITY, SIMPLE_TYPES };
