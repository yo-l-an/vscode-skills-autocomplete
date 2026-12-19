'use strict';

const { readdir } = require('node:fs/promises');
const { join, sep } = require('node:path');

function desktopRoots(home, platform = process.platform, env = process.env) {
  if (platform === 'win32') {
    const local = env.LOCALAPPDATA || join(home, 'AppData', 'Local');
    const roaming = env.APPDATA || join(home, 'AppData', 'Roaming');
    return [
      join(local, 'Claude-Data', 'claude_pzs8sxrjxfjjc'),
      join(roaming, 'Claude'),
      join(local, 'Packages', 'Claude_pzs8sxrjxfjjc', 'LocalCache', 'Roaming', 'Claude'),
    ];
  }
  if (platform === 'darwin') return [join(home, 'Library', 'Application Support', 'Claude')];
  return [join(env.XDG_CONFIG_HOME || join(home, '.config'), 'Claude')];
}

async function entries(path) {
  try {
    return await readdir(path, { withFileTypes: true });
  } catch (error) {
    if (['ENOENT', 'ENOTDIR', 'ELOOP', 'EACCES', 'EPERM'].includes(error.code)) return [];
    throw error;
  }
}

// Desktop stores installed plugins under rpm/<account>/<org>/plugin_*/skills.
// Only traverse real directories, stopping at each skill even if it has subfolders.
async function desktopPluginSkills(roots, concurrency) {
  const skills = new Map();
  let paths = roots.map(root => join(root, 'rpm'));
  for (let level = 0; level < 3; level++) {
    const children = [];
    for (const path of paths) {
      for (const entry of await entries(path)) {
        if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
        if (level < 2) children.push(join(path, entry.name));
        else if (entry.name.startsWith('plugin_')) children.push(join(path, entry.name, 'skills'));
      }
    }
    paths = children;
  }

  const pending = paths.map(path => ({ path, name: '' }));
  async function visit({ path, name }) {
    const files = await entries(path);
    if (name && files.some(file => file.name === 'SKILL.md' && file.isFile())) {
      if (!skills.has(name) || path < skills.get(name)) skills.set(name, path);
      return;
    }
    for (const entry of files) {
      if (entry.isDirectory() && !entry.name.startsWith('.') && entry.name !== 'node_modules') {
        pending.push({ path: path + sep + entry.name, name: entry.name });
      }
    }
  }
  while (pending.length) await Promise.all(pending.splice(-concurrency).map(visit));
  return skills;
}

module.exports = { desktopRoots, desktopPluginSkills };
