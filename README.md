# Skills Autocomplete

Type `/` at the start of a line, after a space, or after an inline-code backtick in a Markdown or plain text file. VS Code narrows the list of local skills as you type. For example, if you have the `animate` skill installed, type `/ani`, select `/animate`, and press Enter or Tab to insert it.

To get suggestions after other punctuation, such as `(/ani` or `"/ani`, or if suggestions are disabled, press Ctrl+Space. Ctrl+Space still ignores a slash inside a word or path, such as `a/b`. For Markdown, use the text editor instead of the preview.

## Preview a skill

Highlight a skill and press **Ctrl+Space** while the suggestion list is open, or click the **>** icon. The details pane shows the description and follows your selection as you move with the arrow keys. Press **Ctrl+Space** again to close it.

## How it finds skills

Each suggestion uses the name of the folder containing `SKILL.md`. Duplicate names appear only once. Discovery checks file names only. When VS Code requests details, the extension reads up to 8 KiB from the selected file to find the `description` in its YAML front matter. Skills are never executed.

### Local sources

- The `skills` folders under `~/.agents`, `~/.codex`, `~/.claude`, `~/.copilot`, `~/.cursor`, and `~/.gemini`. If set, `CODEX_HOME` overrides `~/.codex`.
- Codex system skills and synced Claude skills.
- Claude Desktop (Cowork) skills and plugin skills cached locally across accounts. Nested skills such as `skills/productivity/writing-for-agents` appear as `/writing-for-agents`. The **Claude Desktop** label indicates a local copy, regardless of whether the skill is enabled in the active account. Only the command is inserted.
- Codex and Claude plugins under `plugins/cache`. Suggestions use the form `/plugin:skill`. The extension uses the highest cached version of each plugin, even if the plugin is disabled.

## Refreshing suggestions

Run **Skills Autocomplete: Refresh Skills** from the Command Palette to rescan immediately.

The first slash command loads the list. Later requests reuse it for up to 30 seconds. If you switch back to VS Code at least 5 seconds after a scan, the next slash command checks for changes. Switching windows alone never starts a scan.
