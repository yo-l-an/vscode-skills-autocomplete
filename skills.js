'use strict';

const fs = require('node:fs/promises');
const { join } = require('node:path');

const missing = error => ['ENOENT', 'ENOTDIR', 'ELOOP'].includes(error.code);

async function directories(root) {
  try {
    const entries = await fs.readdir(root, { withFileTypes: true });
    return entries.filter(entry => !entry.name.startsWith('.') &&
      (entry.isDirectory() || entry.isSymbolicLink())).map(entry => entry.name);
  } catch (error) {
    if (missing(error)) return [];
    throw error;
  }
}

// Only visit known installation layouts. Never descend into skill resources.
async function discover(home, codex = join(home, '.codex')) {
  const candidates = [];
  async function collect(root, prefix = '') {
    for (const name of await directories(root)) {
      if (/^[\p{L}\p{N}_][\p{L}\p{N}_.-]*$/u.test(name)) {
        candidates.push({ label: '/' + prefix + name, file: join(root, name, 'SKILL.md') });
      }
    }
  }

  async function plugins(cache) {
    for (const market of await directories(cache)) {
      const base = join(cache, market);
      for (const plugin of await directories(base)) {
        const root = join(base, plugin);
        const versions = await directories(root);
        versions.sort((a, b) => b.localeCompare(a, 'en', { numeric: true }));
        if (versions.length) await collect(join(root, versions[0], 'skills'), plugin + ':');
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

  const labels = new Set();
  async function worker() {
    while (candidates.length) {
      const { label, file } = candidates.pop();
      if (labels.has(label)) continue;
      try {
        if ((await fs.stat(file)).isFile()) labels.add(label);
      } catch (error) {
        if (!missing(error)) throw error;
      }
    }
  }
  await Promise.all(Array.from({ length: 8 }, worker));
  return [...labels].sort();
}

function createIndex(scan) {
  let labels;
  let pending;
  let lastAttempt = -Infinity;

  function refresh() {
    if (!pending) {
      lastAttempt = Date.now();
      pending = scan().then(next => {
        labels = next;
        return labels;
      }).finally(() => { pending = undefined; });
    }
    return pending;
  }

  function warm(maxAge) {
    if (Date.now() - lastAttempt >= maxAge) {
      refresh().catch(error => console.warn('Skills Autocomplete', error));
    }
  }

  return {
    refresh,
    warm,
    get() {
      if (!labels) return refresh();
      warm(30000);
      return labels;
    },
  };
}

function slashPosition(line, cursor) {
  let start = cursor;
  while (start && /[\p{L}\p{N}_.:-]/u.test(line[start - 1])) start--;
  if (!start || line[start - 1] !== '/') return -1;
  return start === 1 || /[\s([{"'\u00ab>]/.test(line[start - 2]) ? start - 1 : -1;
}

module.exports = { createIndex, discover, slashPosition };
