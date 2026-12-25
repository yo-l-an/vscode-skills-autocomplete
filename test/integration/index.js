'use strict';

const assert = require('node:assert/strict');
const vscode = require('vscode');
const { discover } = require('../../src/skills/discovery');
const { readDescription } = require('../../src/skills/description');
const { homedir } = require('node:os');
const { publisher, name } = require('../../package.json');
const { performance } = require('node:perf_hooks');
const { appendFileSync } = require('node:fs');
const { join } = require('node:path');
const resultsFile = join(__dirname, '../../.vscode-test/integration-results.txt');
const commandName = item => item.label.label ?? item.label;

async function measureCompletions() {
  const doc = await vscode.workspace.openTextDocument({ language: 'plaintext', content: 'Test /' });
  const position = new vscode.Position(0, 6);
  const times = [];
  for (let i = 0; i < 41; i++) {
    const start = performance.now();
    const results = await vscode.commands.executeCommand('vscode.executeCompletionItemProvider', doc.uri, position, '/');
    times.push(performance.now() - start);
    assert.ok(results.items.length);
  }
  const first = times.shift();
  times.sort((a, b) => a - b);
  const median = (times[19] + times[20]) / 2;
  appendFileSync(resultsFile, `Completion command (ms): first ${first.toFixed(2)}, median ${median.toFixed(2)}, p95 ${times[37].toFixed(2)}\n`);
}

async function checkBoundaries(label) {
  const has = results => results.items.some(item => commandName(item) === label);
  const complete = async (content, trigger) => {
    const doc = await vscode.workspace.openTextDocument({ language: 'markdown', content });
    const position = new vscode.Position(0, content.length);
    return vscode.commands.executeCommand('vscode.executeCompletionItemProvider', doc.uri, position, trigger);
  };
  assert.ok(has(await complete('Run `/', '/')), 'backtick boundary');
  assert.ok(!has(await complete('See (/', '/')), 'typed slash after punctuation');
  assert.ok(has(await complete('See (/', undefined)), 'Ctrl+Space after punctuation');
  assert.ok(!has(await complete('a/', undefined)), 'Ctrl+Space inside a path');
  appendFileSync(resultsFile, 'Boundary checks passed\n');
}

exports.run = async function () {
  const execute = vscode.commands.executeCommand;
  const skills = await discover(homedir(), process.env.CODEX_HOME || undefined);
  const byCommand = new Map(skills.map(skill => [commandName(skill), skill]));
  const labels = skills.map(skill => skill.label);
  const desktop = labels.find(item => item.label === '/writing-for-agents')
    || labels.find(item => item.description === 'Claude Desktop');
  const label = desktop?.label || labels.find(name => name === '/animate') || labels[0]?.label || labels[0];
  assert.ok(label, 'Integration test requires an installed skill');
  await vscode.extensions.getExtension(`${publisher}.${name}`).activate();
  await new Promise(resolve => setTimeout(resolve, 3000));
  await measureCompletions();
  await checkBoundaries(label);
  await execute('skillsAutocomplete.refresh');
  for (const language of ['markdown', 'plaintext']) {
    const doc = await vscode.workspace.openTextDocument({ language, content: 'Test ' });
    const editor = await vscode.window.showTextDocument(doc);
    await execute('workbench.action.focusActiveEditorGroup');
    editor.selection = new vscode.Selection(0, 5, 0, 5);
    await new Promise(resolve => setTimeout(resolve, 300));
    await execute('type', { text: '/' });
    const results = await execute('vscode.executeCompletionItemProvider', doc.uri, new vscode.Position(0, 6), '/');
    const item = results.items.find(item => commandName(item) === label);
    assert.ok(item, language + ' provider');
    if (desktop) assert.equal(item.label.description, 'Claude Desktop');
    assert.equal(doc.getText(item.range), '/', language + ' replacement range');
    const resolved = await execute('vscode.executeCompletionItemProvider', doc.uri, new vscode.Position(0, 6), '/', 3);
    const first = resolved.items.find(candidate => candidate.documentation && byCommand.has(commandName(candidate)));
    assert.ok(first, language + ' resolved suggestion');
    const selected = byCommand.get(commandName(first));
    const expected = await readDescription(selected.directory);
    assert.equal(first.documentation, expected || 'No description available for this skill.');
    appendFileSync(resultsFile, language + ' resolved details for ' + commandName(first) + '\n');
    await new Promise(resolve => setTimeout(resolve, 500));
    for (const char of label.slice(1, -1)) {
      await execute('type', { text: char });
      await new Promise(resolve => setTimeout(resolve, 30));
    }
    await new Promise(resolve => setTimeout(resolve, 350));
    assert.equal(doc.getText(), 'Test ' + label.slice(0, -1), language + ' input before acceptance');
    await execute('acceptSelectedSuggestion');
    await new Promise(resolve => setTimeout(resolve, 150));
    assert.equal(doc.getText(), 'Test ' + label, language + ' completion');
    appendFileSync(resultsFile, language + ' passed with ' + label + '\n');
  }
  appendFileSync(resultsFile, 'Integration tests passed\n');
};
