'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { createIndex, discover, slashPosition } = require('../skills');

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

test('focus changes only invalidate the cache, scans run on demand', async () => {
  let time = 0;
  let scans = 0;
  const index = createIndex(async () => ['/' + ++scans], () => time);
  index.onFocus();
  assert.equal(scans, 0);
  assert.deepEqual(await index.get(), ['/1']);
  time = 4999;
  index.onFocus();
  assert.deepEqual(index.get(), ['/1']);
  for (let i = 0; i < 20; i++) {
    time += 6000;
    index.onFocus();
  }
  assert.equal(scans, 1);
  assert.deepEqual(await index.get(), ['/2']);
  time += 5000;
  index.onFocus();
  assert.deepEqual(await index.get(), ['/3']);
  time += 29999;
  assert.deepEqual(index.get(), ['/3']);
  time++;
  assert.deepEqual(await index.get(), ['/4']);
});

test('local discovery, deduplication and refresh', async t => {
  const home = await fs.mkdtemp(join(tmpdir(), 'skills-test-'));
  t.after(() => fs.rm(home, { recursive: true, force: true }));
  async function add(folder) {
    await fs.mkdir(join(home, folder), { recursive: true });
    await fs.writeFile(join(home, folder, 'SKILL.md'), '');
  }
  const index = createIndex(() => discover(home));
  assert.deepEqual(await index.get(), []);
  await add('.agents/skills/animate');
  await add('.claude/skills/animate');
  await add('.claude/skills/.trash/unused');
  await add('.claude/skills/synced/group/example');
  await add('.codex/skills/.system/core');
  await add('.codex/plugins/cache/market/demo/1.9/skills/old');
  await add('.codex/plugins/cache/market/demo/1.10/skills/new');
  await fs.mkdir(join(home, '.agents/skills/empty'));
  assert.deepEqual(await index.refresh(), ['/animate', '/core', '/demo:new', '/example']);
  await fs.unlink(join(home, '.codex/skills/.system/core/SKILL.md'));
  assert.deepEqual(await index.refresh(), ['/animate', '/demo:new', '/example']);
});

test('concurrent requests share one scan and failures preserve previous results', async () => {
  let calls = 0;
  const index = createIndex(async () => {
    if (++calls === 2) throw new Error('unavailable');
    return ['/skill' + calls];
  });
  const first = index.get();
  assert.equal(index.refresh(), first);
  const cached = await first;
  for (let i = 0; i < 1000; i++) assert.equal(index.get(), cached);
  assert.equal(calls, 1);
  const failed = index.refresh();
  assert.equal(index.get(), cached);
  await assert.rejects(failed, /unavailable/);
  assert.equal(index.get(), cached);
  assert.deepEqual(await index.refresh(), ['/skill3']);
});
