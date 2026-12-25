'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { slashPosition } = require('../../src/slash-command');

test('typed slash commands only at line start, after whitespace or after a backtick', () => {
  for (const text of ['/', ' /ani', '`/ani', 'Run `/animate', '\t/figma:figma-use', 'Test /foo_bar', 'a\u00a0/a-b']) {
    assert.equal(slashPosition(text, text.length), text.indexOf('/'));
  }
  for (const text of ['', 'word', 'http://', 'a/b', './', '//', 'C:/', '/a/b', '/a ', '(/figma:figma-use', '[/a-b', '](/docs', '"/usr', "'/tmp", '>/dev/null', '\u00ab/a']) {
    assert.equal(slashPosition(text, text.length), -1);
  }
  assert.equal(slashPosition('test /ani here', 9), 5);
  assert.equal(slashPosition('/later', 0), -1);
  const command = '/' + 'a'.repeat(255) + ':' + 'b'.repeat(255);
  const prefix = 'word '.repeat(20000);
  assert.equal(slashPosition(prefix + command, prefix.length + command.length), prefix.length);
  assert.equal(slashPosition(prefix + 'x/abc', prefix.length + 5), -1);
  assert.equal(slashPosition('/a b', 4), -1);
});

test('Ctrl+Space also accepts punctuation and unspaced text before the slash', () => {
  const invoked = { invoked: true };
  for (const text of ['/', ' /ani', '(/figma:figma-use', '"/a', '](/docs', '>/x', '\u00ab/a', '\u3053\u308c/ani']) {
    assert.equal(slashPosition(text, text.length, invoked), text.indexOf('/'));
  }
  for (const text of ['', 'word', 'a/b', 'http://', '//', '/a/b', '/a ', '_/a', '9/a']) {
    assert.equal(slashPosition(text, text.length, invoked), -1);
  }
});
