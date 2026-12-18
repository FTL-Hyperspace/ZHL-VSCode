'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { tokenize } = require('../tokenize');
const { read } = require('./fixtures');

test('grammar', async () =>
{
  const lines = await tokenize(read('Entity.zhl') + '\n"5x":\n', 'source.zhl.repentogon');
  const scope = (line, text) => lines[line].find(t => t.text === text).scopes.join(' ');
  assert.match(scope(1, '__thiscall'), /storage\.modifier\.calling-convention/);
  assert.match(scope(1, 'Remove'), /entity\.name\.function/);
  assert.match(scope(4, 'ecx'), /variable\.language\.register/);
  assert.match(scope(6, 'Entity'), /entity\.name\.type\.struct/);
  assert.match(scope(6, 'depends'), /storage\.modifier\.depends/);
  assert.match(lines[8][0].scopes.join(' '), /meta\.embedded\.block\.cpp/);
  assert.match(scope(10, '__vtable'), /storage\.modifier/);
  assert.match(scope(14, 'skip'), /storage\.modifier/);
  assert.match(scope(20, '_position'), /variable\.other\.member/);
  assert.match(scope(20, '0x294'), /constant\.numeric\.offset/);
  assert.match(scope(22, '0x410'), /constant\.numeric\.size/);
  const bad = lines[lines.length - 2].filter(t => t.scopes.some(s => s.startsWith('invalid'))).map(t => t.text);
  assert.deepStrictEqual(bad, ['5', 'x']);
});
