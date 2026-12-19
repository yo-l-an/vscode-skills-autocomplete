'use strict';

const { readdir } = require('node:fs/promises');
const { stat } = require('node:fs');
const { join, sep } = require('node:path');
const { desktopRoots, desktopPluginSkills } = require('./claude-desktop');

const missing = error => ['ENOENT', 'ENOTDIR', 'ELOOP'].includes(error.code);
const inaccessible = error => ['EACCES', 'EPERM'].includes(error.code);
const concurrency = 8;
const skillName = /^[\p{L}\p{N}_][\p{L}\p{N}_.-]*$/u;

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
  const skills = new Map();
  return new Promise((resolve, reject) => {
    let active = 0;
    function next() {
      while (active < concurrency && candidates.length) {
        const { label, root, name, desktop } = candidates.pop();
        const directory = root + sep + name;
        if (!preferred(skills.get(label), directory, desktop)) continue;
        active++;
        // readdir returns individual path components, so no normalization is needed.
        stat(directory + sep + 'SKILL.md', (error, info) => {
          active--;
          if (error && !missing(error) && !(desktop && inaccessible(error))) {
            candidates.length = 0;
            reject(error);
            return;
          }
          if (info?.isFile() && preferred(skills.get(label), directory, desktop)) {
            skills.set(label, { directory, desktop });
          }
          next();
        });
      }
      if (!active) resolve(skills);
    }
    next();
  });
}

// Choose the same description regardless of which filesystem request finishes first.
function preferred(current, directory, desktop) {
  if (!current) return true;
  if (desktop !== current.desktop) return desktop;
  return directory < current.directory;
}

// Only visit known installation layouts. Never descend into skill resources.
async function discover(home, codex = join(home, '.codex'), roots = desktopRoots(home)) {
  const candidates = [];
  async function collect(root, prefix = '', desktop = false) {
    for (const name of await directories(root)) {
      if (skillName.test(name)) {
        candidates.push({ label: '/' + prefix + name, root, name, desktop });
      }
    }
  }

  async function desktopSkills(root) {
    const cache = join(root, 'local-agent-mode-sessions', 'skills-plugin');
    for (const org of await directories(cache)) {
      const accounts = join(cache, org);
      for (const account of await directories(accounts)) {
        await collect(join(accounts, account, 'skills'), '', true);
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
    ...roots.map(root => desktopSkills(root).catch(error => {
      if (!inaccessible(error)) throw error;
    })),
    ...['.agents', '.copilot', '.cursor', '.gemini'].map(dir => collect(join(home, dir, 'skills'))),
    collect(join(codex, 'skills')),
    collect(join(codex, 'skills', '.system')),
    collect(join(claude, 'skills')),
    plugins(join(codex, 'plugins', 'cache')),
    plugins(join(claude, 'plugins', 'cache')),
  ]);
  for (const bucket of await directories(synced)) await collect(join(synced, bucket));
  const [skills, pluginsByName] = await Promise.all([
    verify(candidates),
    desktopPluginSkills(roots, concurrency),
  ]);
  for (const [name, directory] of pluginsByName) {
    if (!skillName.test(name)) continue;
    const label = '/' + name;
    if (preferred(skills.get(label), directory, true)) skills.set(label, { directory, desktop: true });
  }
  return [...skills.keys()].sort().map(command => {
    const { directory, desktop } = skills.get(command);
    const label = desktop ? { label: command, description: 'Claude Desktop' } : command;
    return { label, directory };
  });
}

module.exports = { discover };
