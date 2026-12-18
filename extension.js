'use strict';

const vscode = require('vscode');
const { homedir } = require('node:os');
const { createIndex, discover, slashPosition } = require('./skills');

function activate(context) {
  const index = createIndex(() => discover(homedir(), process.env.CODEX_HOME || undefined));
  index.warm(0);

  const provider = {
    async provideCompletionItems(document, position, token) {
      const line = document.lineAt(position.line).text;
      const start = slashPosition(line, position.character);
      if (start < 0) return;

      const labels = await index.get();
      if (token.isCancellationRequested) return;
      const range = new vscode.Range(position.with({ character: start }), position);
      return labels.map(label => ({ label, range, kind: vscode.CompletionItemKind.Function }));
    },
  };

  context.subscriptions.push(
    vscode.languages.registerCompletionItemProvider(['markdown', 'plaintext'], provider, '/'),
    vscode.window.onDidChangeWindowState(state => {
      if (state.focused) index.warm(5000);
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
