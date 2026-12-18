'use strict';

const assert = require('node:assert/strict');
const vscode = require('vscode');
const { discover } = require('../skills');
const { homedir } = require('node:os');
const { publisher, name } = require('../package.json');

exports.run = async function () {
  const execute = vscode.commands.executeCommand;
  const labels = await discover(homedir(), process.env.CODEX_HOME || undefined);
  const label = labels.find(name => name === '/animate') || labels[0];
  assert.ok(label, 'Integration test requires an installed skill');
  await vscode.extensions.getExtension(`${publisher}.${name}`).activate();
  await execute('skillsAutocomplete.refresh');

  await new Promise(resolve => setTimeout(resolve, 3000));
  for (const language of ['markdown', 'plaintext']) {
    const doc = await vscode.workspace.openTextDocument({ language, content: 'Test ' });
    const editor = await vscode.window.showTextDocument(doc);
    await execute('workbench.action.focusActiveEditorGroup');
    editor.selection = new vscode.Selection(0, 5, 0, 5);
    await new Promise(resolve => setTimeout(resolve, 300));
    await execute('type', { text: '/' });
    const results = await execute('vscode.executeCompletionItemProvider', doc.uri, new vscode.Position(0, 6), '/');
    assert.ok(results.items.some(item => item.label === label), language + ' provider');
    await new Promise(resolve => setTimeout(resolve, 500));
    for (const char of label.slice(1, -1)) await execute('type', { text: char });
    await new Promise(resolve => setTimeout(resolve, 350));
    await execute('acceptSelectedSuggestion');
    await new Promise(resolve => setTimeout(resolve, 150));
    assert.equal(doc.getText(), 'Test ' + label, language + ' completion');
    require('node:fs').appendFileSync(__dirname + '/../.vscode-test/results.txt', language + ' passed\n');
  }
};
