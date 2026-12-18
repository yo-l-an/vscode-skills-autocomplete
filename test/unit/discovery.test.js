'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { createIndex } = require('../../src/skills/cache');
const { desktopRoots } = require('../../src/skills/claude-desktop');
const { discover } = require('../../src/skills/discovery');

test('local discovery, deduplication and refresh', async t => {
  const home = await fs.mkdtemp(join(tmpdir(), 'skills-test-'));
  t.after(() => fs.rm(home, { recursive: true, force: true }));
  async function add(folder) {
    await fs.mkdir(join(home, folder), { recursive: true });
    await fs.writeFile(join(home, folder, 'SKILL.md'), '');
  }
  const index = createIndex(() => discover(home, undefined, []));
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

test('Desktop labels survive duplicates and disappear when the Desktop copy is removed', async t => {
  const home = await fs.mkdtemp(join(tmpdir(), 'desktop-skills-'));
  t.after(() => fs.rm(home, { recursive: true, force: true }));
  const local = join(home, 'local');
  const roots = desktopRoots(home, 'win32', { LOCALAPPDATA: local });
  const root = join(local, 'Claude-Data', 'claude_pzs8sxrjxfjjc');
  const accounts = join(root, 'local-agent-mode-sessions', 'skills-plugin', 'org');
  const scan = () => discover(home, undefined, roots);
  async function add(folder) {
    await fs.mkdir(folder, { recursive: true });
    await fs.writeFile(join(folder, 'SKILL.md'), '');
  }
  const shared = join(accounts, 'first', 'skills', 'shared');
  await add(shared);
  await add(join(home, '.claude', 'skills', 'synced', 'bucket', 'shared'));
  await add(join(home, '.claude', 'skills', 'local'));
  await add(join(accounts, 'first', 'skills', 'pdf'));
  await add(join(accounts, 'second', 'skills', 'pdf'));
  await add(join(accounts, 'second', '.aside', 'skills', 'old'));
  await fs.mkdir(join(accounts, 'second', 'skills', 'local'));
  const pdf = { label: '/pdf', description: 'Claude Desktop' };
  assert.deepEqual(await scan(), ['/local', pdf, { label: '/shared', description: 'Claude Desktop' }]);
  await fs.unlink(join(shared, 'SKILL.md'));
  assert.deepEqual(await scan(), ['/local', pdf, '/shared']);
});
