'use strict';

const { readdir } = require('node:fs/promises');
const { stat } = require('node:fs');
const { join, sep } = require('node:path');

const missing = error => ['ENOENT', 'ENOTDIR', 'ELOOP'].includes(error.code);
const concurrency = 8;

async function directories(root) {
  try {
    const entries = await readdir(root, { withFileTypes: true });
    return entries.filter(entry => !entry.name.startsWith('.') &&
      (entry.isDirectory() || entry.isSymbolicLink())).map(entry => entry.name);
  } catch (error) {
    if (missing(error)) return [];
    throw error;
  }
}

// Keep filesystem work bounded without allocating a promise for every file.
function verify(candidates) {
  const labels = new Set();
  return new Promise((resolve, reject) => {
    let active = 0;
    function next() {
      while (active < concurrency && candidates.length) {
        const { label, root, name } = candidates.pop();
        if (labels.has(label)) continue;
        active++;
        // readdir returns individual path components, so no normalization is needed.
        stat(root + sep + name + sep + 'SKILL.md', (error, info) => {
          active--;
          if (error && !missing(error)) {
            candidates.length = 0;
            reject(error);
            return;
          }
          if (info?.isFile()) labels.add(label);
          next();
        });
      }
      if (!active) resolve([...labels].sort());
    }
    next();
  });
}

// Only visit known installation layouts. Never descend into skill resources.
async function discover(home, codex = join(home, '.codex')) {
  const candidates = [];
  async function collect(root, prefix = '') {
    for (const name of await directories(root)) {
      if (/^[\p{L}\p{N}_][\p{L}\p{N}_.-]*$/u.test(name)) {
        candidates.push({ label: '/' + prefix + name, root, name });
      }
    }
  }

  async function plugins(cache) {
    for (const market of await directories(cache)) {
      const base = join(cache, market);
      const names = await directories(base);
      for (let i = 0; i < names.length; i += concurrency) {
        await Promise.all(names.slice(i, i + concurrency).map(async plugin => {
          const root = base + sep + plugin;
          const versions = await directories(root);
          versions.sort((a, b) => b.localeCompare(a, 'en', { numeric: true }));
          if (versions.length) await collect(root + sep + versions[0] + sep + 'skills', plugin + ':');
        }));
      }
    }
  }

  const claude = join(home, '.claude');
  const synced = join(claude, 'skills', 'synced');
  await Promise.all([
    ...['.agents', '.copilot', '.cursor', '.gemini'].map(dir => collect(join(home, dir, 'skills'))),
    collect(join(codex, 'skills')),
    collect(join(codex, 'skills', '.system')),
    collect(join(claude, 'skills')),
    plugins(join(codex, 'plugins', 'cache')),
    plugins(join(claude, 'plugins', 'cache')),
  ]);
  for (const bucket of await directories(synced)) await collect(join(synced, bucket));
  return verify(candidates);
}

module.exports = { discover };
