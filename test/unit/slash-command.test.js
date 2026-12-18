'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { slashPosition } = require('../../src/slash-command');

test('slash commands only at token boundaries', () => {
  for (const text of ['/', ' /ani', '(/figma:figma-use', 'Test /foo_bar', '[/a-b']) {
    assert.equal(slashPosition(text, text.length), text.indexOf('/'));
  }
  for (const text of ['', 'word', 'http://', 'a/b', './', '//', 'C:/', '/a/b', '/a ']) {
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
