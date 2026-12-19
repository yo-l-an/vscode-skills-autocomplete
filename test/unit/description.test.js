'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { parseDescription, readDescription } = require('../../src/skills/description');

test('reads plain and quoted front matter without interpreting Markdown', () => {
  const parse = value => parseDescription('\uFEFF---\r\nname: test\r\ndescription: ' + value + '\r\n---\r\nBody');
  assert.equal(parse('Write C# code # comment'), 'Write C# code');
  assert.equal(parse("'It''s useful: résumé'"), "It's useful: résumé");
  assert.equal(parse('"Use \\"quoted\\" text"'), 'Use "quoted" text');
  assert.equal(parse('[link](command:example)'), '[link](command:example)');
});

test('handles folded and literal descriptions and stops at the next field', () => {
  const parse = style => parseDescription('---\ndescription: ' + style + '\n  First line\n  Second line\nother: value\n---');
  assert.equal(parse('>-'), 'First line Second line');
  assert.equal(parse('|'), 'First line\nSecond line');
  assert.equal(parse(''), 'First line Second line');
});

test('ignores missing, incomplete and nested descriptions', () => {
  assert.equal(parseDescription('description: no header'), undefined);
  assert.equal(parseDescription('---\ndescription: truncated'), undefined);
  assert.equal(parseDescription('---\nmetadata:\n  description: nested\n---\ndescription: body'), undefined);
});

test('reads only a bounded header and tolerates cancellation, edits and deletion', async t => {
  const folder = await fs.mkdtemp(join(tmpdir(), 'skill-description-'));
  t.after(() => fs.rm(folder, { recursive: true, force: true }));
  const file = join(folder, 'SKILL.md');
  await fs.writeFile(file, '---\ndescription: ' + 'x'.repeat(9000) + '\n---');
  assert.equal(await readDescription(folder), undefined);
  await fs.writeFile(file, '---\ndescription: Updated\n---\n' + 'x'.repeat(9000));
  assert.equal(await readDescription(folder, { isCancellationRequested: true }), undefined);
  assert.equal(await readDescription(folder), 'Updated');
  await fs.unlink(file);
  assert.equal(await readDescription(folder), undefined);
});
