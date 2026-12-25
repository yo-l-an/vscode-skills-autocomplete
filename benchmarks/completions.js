'use strict';

// Run with npm run benchmark -- [extension directory].
const { resolve, join } = require('node:path');
const { homedir } = require('node:os');
const { performance } = require('node:perf_hooks');
const { createRequire } = require('node:module');
const { compileFunction } = require('node:vm');
const { existsSync, readFileSync } = require('node:fs');
const assert = require('node:assert/strict');

const root = resolve(process.argv[2] || '.');
const filename = require.resolve(root);
const discovery = join(root, 'src/skills/discovery.js');
// Support comparisons against earlier versions with a single skills.js file.
const { discover } = require(existsSync(discovery) ? discovery : join(root, 'skills'));
const scan = () => discover(homedir(), process.env.CODEX_HOME || undefined);
const median = values => values.sort((a, b) => a - b)[values.length >> 1];

async function measure(name, run, batch, rounds = 15) {
  const times = [], heaps = [];
  for (let i = -3; i < rounds; i++) {
    global.gc();
    const before = process.memoryUsage().heapUsed;
    const start = performance.now();
    const result = await run(batch);
    const elapsed = performance.now() - start;
    const delta = process.memoryUsage().heapUsed - before;
    if (i >= 0) {
      times.push(elapsed * 1000 / batch);
      if (delta > 0) heaps.push(delta / batch);
    }
    assert.ok(result >= 0);
  }
  console.log(name, 'median us/op', median(times).toFixed(3),
    'approx heap delta B/op before GC', Math.round(median(heaps)));
}

async function main() {
  const labels = await scan();
  console.log(process.version, labels.length, 'skills');
  await measure('Scan', async () => (await scan()).length, 1, 31);

  const copies = [];
  global.gc();
  const initial = process.memoryUsage().heapUsed;
  for (let i = 0; i < 80; i++) copies.push(await scan());
  global.gc();
  console.log('Retained B/skill list (estimate)', Math.round((process.memoryUsage().heapUsed - initial) / copies.length));
  assert.deepEqual(copies.at(-1), labels);

  // Isolate the extension's work from the editor, IPC and other providers.
  let provider, refresh;
  const vscode = {
    languages: { registerCompletionItemProvider(_, value) { provider = value; } },
    commands: { registerCommand(_, fn) { refresh = fn; } },
    window: { onDidChangeWindowState() {}, setStatusBarMessage() {} },
    CompletionItemKind: { Function: 2 },
    CompletionTriggerKind: { Invoke: 0, TriggerCharacter: 1 },
    Range: class { constructor(start, end) { this.start = start; this.end = end; } },
  };
  const localRequire = createRequire(filename);
  const load = compileFunction(readFileSync(filename, 'utf8'), ['require', 'module'], { filename });
  const extension = {};
  load(id => id === 'vscode' ? vscode : localRequire(id), extension);
  extension.exports.activate({ subscriptions: [] });
  await refresh();
  async function benchmarkLine(text, batch) {
    const doc = { lineAt: () => ({ text }) };
    const position = { line: 0, character: text.length, with: change => change };
    const token = { isCancellationRequested: false };
    const context = { triggerKind: vscode.CompletionTriggerKind.TriggerCharacter };
    const invoke = () => provider.provideCompletionItems(doc, position, token, context);
    if (text.endsWith('/')) {
      const items = await invoke();
      assert.deepEqual(items.map(item => item.label), labels.map(skill => skill.directory ? skill.label : skill));
      if (items.length && provider.resolveCompletionItem) {
        assert.ok(items.every(item => item.documentation === undefined));
        await measure('Resolve selected skill', async () => {
          const item = await provider.resolveCompletionItem({ ...items[0] }, token);
          return item.documentation.length;
        }, 1);
      }
    }
    await measure(text.length > 100 ? 'Long token' : text, async n => {
      let count = 0;
      for (let i = 0; i < n; i++) {
        const response = invoke();
        const items = response?.then ? await response : response;
        count += items?.length || 0;
      }
      return count;
    }, batch);
  }
  await benchmarkLine('Type /', 200);
  await benchmarkLine('Plain text', 2000);
  await benchmarkLine('x'.repeat(100000), 10);
}

main().catch(error => { console.error(error); process.exitCode = 1; });
