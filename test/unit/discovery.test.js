'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { createIndex } = require('../../src/skills/cache');
const { discover } = require('../../src/skills/discovery');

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
