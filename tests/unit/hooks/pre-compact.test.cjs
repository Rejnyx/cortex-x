// pre-compact.test.cjs — PreCompact state-snapshot hook contract.
//
// pre-compact.cjs runs before Claude Code compacts the conversation.
// It snapshots the active sprint state from PROGRESS.md (if present) +
// CLAUDE.md context to .claude/compact-state.md so that resume sessions
// can recover where the user left off.
//
// Contract (per source: shared/hooks/pre-compact.cjs):
//   - Input: stdin payload { hook_event_name: 'PreCompact', trigger, ... }
//     (the hook does not actually read stdin — it operates from process.cwd())
//   - Side effect: writes <cwd>/.claude/compact-state.md with snapshot
//   - Stdout: human-readable status lines (NOT JSON)
//   - Exit 0 always
//
// Per Anthropic docs (code.claude.com/docs/en/hooks), PreCompact non-zero
// stderr is fed to Claude but does not abort compaction. So the only thing
// the test needs to assert is: .claude/compact-state.md gets written.

'use strict';

const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { runHook } = require('../../_helpers/run-hook.cjs');

function makeTmpProject(name, files = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `cortex-precompact-test-${name}-`));
  for (const [filename, content] of Object.entries(files)) {
    const fullPath = path.join(dir, filename);
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, content);
  }
  return dir;
}

function runPreCompactIn(cwd) {
  return runHook('pre-compact', '', { cwd });
}

describe('pre-compact: state file write', () => {
  let tmp;
  after(() => { if (tmp) fs.rmSync(tmp, { recursive: true, force: true }); });

  test('writes .claude/compact-state.md on bare project', () => {
    tmp = makeTmpProject('bare', {
      'package.json': JSON.stringify({ name: 'bare-fixture' }),
    });
    const r = runPreCompactIn(tmp);
    assert.equal(r.exitCode, 0, `stderr: ${r.stderr}`);
    const stateFile = path.join(tmp, '.claude', 'compact-state.md');
    assert.ok(fs.existsSync(stateFile), `expected ${stateFile} to be written`);
    const content = fs.readFileSync(stateFile, 'utf8');
    assert.match(content, /Compact Recovery State/i);
    assert.match(content, /Auto-generated at \d{4}-/);
  });
});

describe('pre-compact: sprint extraction from PROGRESS.md', () => {
  let tmp;
  after(() => { if (tmp) fs.rmSync(tmp, { recursive: true, force: true }); });

  test('captures active sprint name when PROGRESS.md present', () => {
    tmp = makeTmpProject('with-progress', {
      'package.json': JSON.stringify({ name: 'with-progress-fixture' }),
      'PROGRESS.md': [
        '## Sprint 2.5 — Active feature work',
        '',
        '| Story | Popis | Stav |',
        '|---|---|---|',
        '| S2.5.1 | First story | done |',
        '| S2.5.2 | Second story | pending |',
      ].join('\n'),
    });
    const r = runPreCompactIn(tmp);
    assert.equal(r.exitCode, 0);
    const stateFile = path.join(tmp, '.claude', 'compact-state.md');
    const content = fs.readFileSync(stateFile, 'utf8');
    assert.match(content, /Sprint 2\.5/);
  });

  test('mentions CLAUDE.md when present', () => {
    tmp = makeTmpProject('with-claude', {
      'package.json': JSON.stringify({ name: 'with-claude-fixture' }),
      'CLAUDE.md': '# Project instructions\n',
    });
    const r = runPreCompactIn(tmp);
    assert.equal(r.exitCode, 0);
    const stateFile = path.join(tmp, '.claude', 'compact-state.md');
    const content = fs.readFileSync(stateFile, 'utf8');
    assert.match(content, /CLAUDE\.md/);
  });

  test('handles missing .claude/ dir (creates parents)', () => {
    tmp = makeTmpProject('no-claude-dir', {
      'package.json': JSON.stringify({ name: 'no-claude-dir-fixture' }),
    });
    // Confirm .claude/ does not exist yet
    assert.ok(!fs.existsSync(path.join(tmp, '.claude')));
    const r = runPreCompactIn(tmp);
    assert.equal(r.exitCode, 0);
    assert.ok(fs.existsSync(path.join(tmp, '.claude', 'compact-state.md')),
      'pre-compact must mkdirSync .claude/ before writing the state file');
  });
});

describe('pre-compact: idempotency + safety', () => {
  let tmp;
  after(() => { if (tmp) fs.rmSync(tmp, { recursive: true, force: true }); });

  test('overwrites existing state file (subsequent run replaces)', () => {
    tmp = makeTmpProject('idempotent', {
      'package.json': JSON.stringify({ name: 'idempotent-fixture' }),
      '.claude/compact-state.md': '# Stale content\nFrom a previous run.',
    });
    const r = runPreCompactIn(tmp);
    assert.equal(r.exitCode, 0);
    const content = fs.readFileSync(path.join(tmp, '.claude', 'compact-state.md'), 'utf8');
    assert.match(content, /Compact Recovery State/);
    assert.ok(!content.includes('Stale content'),
      'pre-compact must overwrite stale state, not append');
  });

  test('respects 5s timeout', () => {
    tmp = makeTmpProject('budget', {
      'package.json': JSON.stringify({ name: 'budget-fixture' }),
    });
    const r = runPreCompactIn(tmp);
    assert.equal(r.timedOut, false);
    assert.equal(r.exitCode, 0);
  });
});

describe('pre-compact: failure-mid-write resilience', () => {
  let tmp;
  after(() => {
    if (tmp) {
      // Restore writability so cleanup works on Linux/macOS where chmod stuck
      try { fs.chmodSync(path.join(tmp, '.claude'), 0o755); } catch {}
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  test('handles malformed PROGRESS.md without crashing', () => {
    tmp = makeTmpProject('malformed', {
      'package.json': JSON.stringify({ name: 'malformed-fixture' }),
      'PROGRESS.md': '## Sprint X\n\n| ill-formed table\n||| empty cells\n```\nunclosed code fence',
    });
    const r = runPreCompactIn(tmp);
    // Should NOT crash on malformed input — pre-compact is best-effort
    assert.equal(r.exitCode, 0, `crashed on malformed PROGRESS.md; stderr: ${r.stderr}`);
    // State file should still be written (even if minimal)
    assert.ok(fs.existsSync(path.join(tmp, '.claude', 'compact-state.md')));
  });

  test('does not crash on extremely large PROGRESS.md (10k lines)', () => {
    const lines = ['## Sprint Stress', '', '| Story | Popis | Stav |', '|---|---|---|'];
    for (let i = 0; i < 10000; i++) {
      lines.push(`| S-${i} | story ${i} | ${i % 3 === 0 ? 'done' : 'pending'} |`);
    }
    tmp = makeTmpProject('large', {
      'package.json': JSON.stringify({ name: 'large-fixture' }),
      'PROGRESS.md': lines.join('\n'),
    });
    const r = runPreCompactIn(tmp);
    assert.equal(r.exitCode, 0);
    assert.equal(r.timedOut, false, '10k-line PROGRESS.md should still be processed in <5s');
  });

  test('writes deterministic ASCII (no PII regression)', () => {
    tmp = makeTmpProject('det', {
      'package.json': JSON.stringify({ name: 'det-fixture' }),
      'PROGRESS.md': '## Sprint Det\n\n| ID | Popis | Stav |\n|---|---|---|\n| D1 | first | pending |',
    });
    const r = runPreCompactIn(tmp);
    assert.equal(r.exitCode, 0);
    const content = fs.readFileSync(path.join(tmp, '.claude', 'compact-state.md'), 'utf8');
    // Catches "we accidentally write process.env.HOME or os.homedir() into
    // the state file" regression.
    const lower = content.toLowerCase();
    assert.ok(
      !lower.includes('/c/users/david/') && !lower.includes('c:\\users\\david\\'),
      `state file leaked Dave-specific path; content:\n${content.slice(0, 500)}`
    );
  });
});

// 9. 11. 2026: the session's cwd was the memory folder, its plan lived in another repo
// (PLAN-kosik.md) and another project's PROGRESS.md had been frozen since June.
describe('pre-compact: trackers the session worked with, frozen trackers', () => {
  const dirs = [];
  after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });

  function transcriptTouching(files) {
    const t = makeTmpProject('transcript', {});
    dirs.push(t);
    const lines = files.map((f) => JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Write', input: { file_path: f, content: 'x' } }] } }));
    const p = path.join(t, 'session.jsonl');
    fs.writeFileSync(p, lines.join('\n') + '\n');
    return p;
  }

  test('a plan written outside cwd ends up in the recovery state with its open stories', () => {
    const cwd = makeTmpProject('cwd-without-progress', { 'notes.md': 'x' });
    const repo = makeTmpProject('other-repo', {
      'src/PLAN-kosik.md': ['# Plan', '', '| Story | Popis | Stav |', '|---|---|---|', '| K0 | Zmerit DOM kosiku | pending |', '| K1 | Sticky souhrn | done |'].join('\n'),
    });
    dirs.push(cwd, repo);
    const plan = path.join(repo, 'src', 'PLAN-kosik.md');
    const r = runHook('pre-compact', { hook_event_name: 'PreCompact', transcript_path: transcriptTouching([plan]) }, { cwd });
    assert.equal(r.exitCode, 0, r.stderr);
    const state = fs.readFileSync(path.join(cwd, '.claude', 'compact-state.md'), 'utf8');
    assert.match(state, /Other trackers this session worked with/);
    assert.ok(state.includes(plan), 'plan path listed');
    assert.match(state, /K0 — pending — Zmerit DOM kosiku/);
    assert.doesNotMatch(state, /K1 — done/);
  });

  test('a tracker with a stale banner is named as frozen', () => {
    const cwd = makeTmpProject('frozen', {
      'PROGRESS.md': ['# PROGRESS — Kiosek build', '', '> ZASTARALÉ — zamrzlé u 2. session', '', '| # | Polozka | Stav |', '|---|---|---|', '| 0.1 | Editor | done |'].join('\n'),
    });
    dirs.push(cwd);
    const r = runHook('pre-compact', { hook_event_name: 'PreCompact' }, { cwd });
    assert.equal(r.exitCode, 0, r.stderr);
    const state = fs.readFileSync(path.join(cwd, '.claude', 'compact-state.md'), 'utf8');
    assert.match(state, /Frozen trackers — fix, do not work around/);
    assert.match(state, /ZASTARAL/);
    assert.match(r.stdout, /FROZEN trackers: 1/);
  });

  test('open stories untouched for a week count as frozen, history does not', () => {
    const cwd = makeTmpProject('old-open', {
      'PROGRESS.md': ['| Story | Popis | Stav |', '|---|---|---|', '| A1 | Neco | pending |'].join('\n'),
      'archive/PROGRESS-kiosek-historie.md': '> ZASTARALÉ\n',
    });
    dirs.push(cwd);
    const old = Date.now() / 1000 - 10 * 86400;
    fs.utimesSync(path.join(cwd, 'PROGRESS.md'), old, old);
    const hist = path.join(cwd, 'archive', 'PROGRESS-kiosek-historie.md');
    const r = runHook('pre-compact', { hook_event_name: 'PreCompact', transcript_path: transcriptTouching([hist]) }, { cwd });
    assert.equal(r.exitCode, 0, r.stderr);
    const state = fs.readFileSync(path.join(cwd, '.claude', 'compact-state.md'), 'utf8');
    assert.match(state, /1 nedokončených bodů a 1\d dní beze změny/);
    assert.ok(!state.includes('PROGRESS-kiosek-historie'), 'history file is not a tracker');
  });
});

describe('pre-compact: a tracker that only mentions frozen trackers is not frozen', () => {
  let tmp;
  after(() => { if (tmp) fs.rmSync(tmp, { recursive: true, force: true }); });
  test('no banner in capitals, fresh file -> no frozen section', () => {
    tmp = makeTmpProject('mentions', {
      'PROGRESS.md': ['# PROGRESS: zivy stav', '', 'Zamrzlý tracker hlásí hooky session-start a pre-compact.', '', '| Story | Popis | Stav |', '|---|---|---|', '| K0 | Zmerit | pending |'].join('\n'),
    });
    const r = runHook('pre-compact', { hook_event_name: 'PreCompact' }, { cwd: tmp });
    assert.equal(r.exitCode, 0, r.stderr);
    const state = fs.readFileSync(path.join(tmp, '.claude', 'compact-state.md'), 'utf8');
    assert.doesNotMatch(state, /Frozen trackers/);
  });
});
