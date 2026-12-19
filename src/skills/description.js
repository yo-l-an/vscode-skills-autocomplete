'use strict';

const { open } = require('node:fs/promises');
const { join } = require('node:path');

// Read just the top-level description scalar, without interpreting YAML tags or Markdown.
function parseDescription(text) {
  const end = text.search(/\n---[ \t]*\r?(?:\n|$)/);
  if (end < 0) return;
  const lines = text.slice(0, end).split(/\r?\n/);
  if (lines[0].trim() !== '---') return;
  const start = lines.findIndex(line => /^description:($|\s)/.test(line));
  if (start < 1) return;

  const first = lines[start].slice('description:'.length).trim();
  const block = /^[>|][+-]?(?:\s+#.*)?$/.test(first);
  const parts = block ? [] : [first];
  for (let i = start + 1; i < lines.length; i++) {
    if (/^\S/.test(lines[i])) break;
    parts.push(lines[i].trim());
  }
  const value = parts.join(block && first[0] === '|' ? '\n' : ' ').trim();
  if (!value) return;
  if (block) return value;
  if (value.startsWith("'") && value.endsWith("'")) return value.slice(1, -1).replace(/''/g, "'");
  if (value.startsWith('"') && value.endsWith('"')) {
    try { return JSON.parse(value); } catch { return value.slice(1, -1); }
  }
  return value.replace(/[ \t]#.*$/, '').trim();
}

async function readDescription(directory, token) {
  if (token?.isCancellationRequested) return;
  let file;
  try {
    file = await open(join(directory, 'SKILL.md'), 'r');
    if (token?.isCancellationRequested) return;
    const buffer = Buffer.allocUnsafe(8192);
    const { bytesRead } = await file.read(buffer);
    if (!token?.isCancellationRequested) return parseDescription(buffer.toString('utf8', 0, bytesRead));
  } catch {
    // The skill may have been removed since discovery.
    return undefined;
  } finally {
    await file?.close();
  }
}

module.exports = { parseDescription, readDescription };
