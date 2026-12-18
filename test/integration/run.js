'use strict';

const { execSync } = require('node:child_process');
const { mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const { resolve } = require('node:path');

const root = resolve(__dirname, '../..');
const profile = resolve(root, '.vscode-test');
const results = resolve(profile, 'integration-results.txt');
mkdirSync(profile, { recursive: true });
writeFileSync(results, '');

// VS Code requires absolute extension paths and can exit successfully on test errors.
const cwd = process.platform === 'win32' ? '%CD%' : '$PWD';
execSync([
  'code --disable-extensions --wait',
  '--user-data-dir .vscode-test/profile --extensions-dir .vscode-test/extensions',
  `--extensionDevelopmentPath="${cwd}"`,
  `--extensionTestsPath="${cwd}/test/integration/index.js"`,
].join(' '), { cwd: root, stdio: 'inherit' });

const output = readFileSync(results, 'utf8');
process.stdout.write(output);
if (!output.endsWith('Integration tests passed\n')) {
  throw new Error('Integration tests did not finish successfully. See .vscode-test/profile/logs.');
}
