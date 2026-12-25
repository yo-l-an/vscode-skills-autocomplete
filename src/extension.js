'use strict';

const vscode = require('vscode');
const { homedir } = require('node:os');
const { createIndex } = require('./skills/cache');
const { discover } = require('./skills/discovery');
const { readDescription } = require('./skills/description');
const { slashPosition } = require('./slash-command');

function completionItems(skills, position, start) {
  const range = new vscode.Range(position.with({ character: start }), position);
  const kind = vscode.CompletionItemKind.Function;
  return skills.map(({ label, directory }) => ({ label, range, kind, directory }));
}

function activate(context) {
  const index = createIndex(() => discover(homedir(), process.env.CODEX_HOME || undefined));

  const provider = {
    provideCompletionItems(document, position, token, context) {
      if (token.isCancellationRequested) return;
      const line = document.lineAt(position.line).text;
      const invoked = context?.triggerKind === vscode.CompletionTriggerKind.Invoke;
      const start = slashPosition(line, position.character, { invoked });
      if (start < 0) return;

      const skills = index.get();
      if (Array.isArray(skills)) return completionItems(skills, position, start);
      return skills.then(results => {
        if (!token.isCancellationRequested) return completionItems(results, position, start);
      });
    },
    async resolveCompletionItem(item, token) {
      const description = await readDescription(item.directory, token);
      if (token.isCancellationRequested) return;
      item.documentation = description || 'No description available for this skill.';
      return item;
    },
  };

  context.subscriptions.push(
    vscode.languages.registerCompletionItemProvider(['markdown', 'plaintext'], provider, '/'),
    vscode.window.onDidChangeWindowState(state => {
      if (state.focused) index.onFocus();
    }),
    vscode.commands.registerCommand('skillsAutocomplete.refresh', async () => {
      try {
        const labels = await index.refresh();
        vscode.window.setStatusBarMessage(`Skills Autocomplete: Found ${labels.length} ${labels.length === 1 ? 'skill' : 'skills'}`, 3000);
      } catch (error) {
        vscode.window.showErrorMessage(`Skills Autocomplete: Failed to refresh skills. ${error.message}`);
      }
    }),
  );
}

module.exports = { activate };
