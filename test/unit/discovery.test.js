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
  const skills = await index.refresh();
  assert.deepEqual(skills.map(skill => skill.label), ['/animate', '/core', '/demo:new', '/example']);
  assert.equal(skills[2].directory, join(home, '.codex/plugins/cache/market/demo/1.10/skills/new'));
  await fs.unlink(join(home, '.codex/skills/.system/core/SKILL.md'));
  assert.deepEqual((await index.refresh()).map(skill => skill.label), ['/animate', '/demo:new', '/example']);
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
  const skills = await scan();
  assert.deepEqual(skills.map(skill => skill.label), ['/local', pdf, { label: '/shared', description: 'Claude Desktop' }]);
  assert.equal(skills[2].directory, shared);
  await fs.unlink(join(shared, 'SKILL.md'));
  const refreshed = await scan();
  assert.deepEqual(refreshed.map(skill => skill.label), ['/local', pdf, '/shared']);
  assert.equal(refreshed[2].directory, join(home, '.claude/skills/synced/bucket/shared'));
});

test('Desktop plugins expose nested skill names without indexing skill resources', async t => {
  const home = await fs.mkdtemp(join(tmpdir(), 'desktop-plugins-'));
  t.after(() => fs.rm(home, { recursive: true, force: true }));
  const root = join(home, 'Claude');
  const account = join(root, 'rpm', 'account', 'org');
  const plugin = join(account, 'plugin_example', 'skills');
  const skill = join(plugin, 'productivity', 'writing-for-agents');
  const scan = () => discover(home, undefined, [root]);
  for (const folder of [
    skill,
    join(skill, 'examples', 'ignored'),
    join(plugin, 'mobile', 'animations', 'ui', 'motion'),
    join(plugin, 'flat'),
    join(plugin, '.trash', 'old'),
    join(account, 'plugin_other', 'skills', 'flat'),
    join(account, 'other', 'skills', 'unrelated'),
    join(home, '.agents', 'skills', 'flat'),
  ]) {
    await fs.mkdir(folder, { recursive: true });
    await fs.writeFile(join(folder, 'SKILL.md'), '');
  }
  const expected = ['/flat', '/motion', '/writing-for-agents']
    .map(label => ({ label, description: 'Claude Desktop' }));
  const skills = await scan();
  assert.deepEqual(skills.map(item => item.label), expected);
  assert.equal(skills[2].directory, skill);
  await fs.rename(skill, join(plugin, '.trash', 'writing-for-agents'));
  assert.deepEqual((await scan()).map(item => item.label), expected.slice(0, 2));
});
