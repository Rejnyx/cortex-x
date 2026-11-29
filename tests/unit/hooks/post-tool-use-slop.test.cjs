// post-tool-use-slop.test.cjs: the PostToolUse hook tells Claude about AI slop in prose it just wrote
// (David 31. 10. 2026). Only new text, only prose files, never blocks.
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { runHook, parseHookOutput } = require('../../_helpers/run-hook.cjs');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cortex-slop-hook-'));
const env = { CORTEX_DATA_HOME: dir, CORTEX_BUDGET_DISABLED: '1' };

function context(payload) {
  const r = runHook('post-tool-use', payload, { cwd: dir, env });
  assert.equal(r.exitCode, 0);
  return parseHookOutput(r.stdout)?.hookSpecificOutput?.additionalContext ?? '';
}

test('a Write of slop into a markdown file comes back as context', () => {
  const note = context({ tool_name: 'Write', tool_input: { file_path: path.join(dir, 'mapa.md'), content: 'Nejde jen o bannery.\nCelá pipeline na jednom místě.' } });
  assert.match(note, /2 nálezů AI slopu v mapa\.md/);
  assert.match(note, /Přepiš to/);
});

test('an Edit is checked on its new text only', () => {
  const file = path.join(dir, 'doc.md');
  fs.writeFileSync(file, 'Nejde jen o staré věci.\n');
  assert.equal(context({ tool_name: 'Edit', tool_input: { file_path: file, old_string: 'x', new_string: 'Bannery 1920×600 z fotky klienta.' } }), '');
  assert.match(context({ tool_name: 'Edit', tool_input: { file_path: file, old_string: 'x', new_string: 'Výsledek? Rychlost.' } }), /otázka a odpověď/);
});

test('code files and opted-out files stay silent', () => {
  assert.equal(context({ tool_name: 'Write', tool_input: { file_path: path.join(dir, 'a.ts'), content: '// Nejde jen o kód.' } }), '');
  const rules = path.join(dir, 'pravidla.md');
  fs.writeFileSync(rules, '<!-- slop-check: off -->\n');
  assert.equal(context({ tool_name: 'Edit', tool_input: { file_path: rules, old_string: 'x', new_string: 'Nejde jen o X.' } }), '');
});
