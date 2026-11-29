/**
 * Pre-Compact — Global Hook
 * Saves sprint state before context compaction for recovery.
 * Works in ANY project with PROGRESS.md.
 *
 * Parsing lives in _lib/progress.cjs, shared with session-start.cjs — the two
 * hooks each had their own copy and drifted into the same wrong answer.
 *
 * Besides <cwd>/PROGRESS.md it saves every tracker (PROGRESS*.md, PLAN-*.md)
 * the session wrote or edited, and names frozen ones (_lib/trackers.cjs):
 * the session's cwd is often not where its plan lives.
 */
const fs = require('fs');
const path = require('path');
const { parseProgress, activeSection, summaryLine } = require('./_lib/progress.cjs');
const { sessionTrackers, frozenReason, samePath } = require('./_lib/trackers.cjs');

const ROOT = process.cwd();
const STATE_FILE = path.join(ROOT, '.claude', 'compact-state.md');

function readFile(fp) {
  try { return fs.readFileSync(path.join(ROOT, fp), 'utf8'); } catch { return null; }
}

/** "S1.14 — pending — Verifikace S1 … (Sprint 1 — MVP appka)" */
function describe(s) {
  const where = s.section ? ` (${s.section})` : '';
  return `- ${s.id} — ${s.state} — ${s.text}${where}`;
}

/** stdin { session_id, transcript_path, cwd, trigger } — absent when run by hand. */
function readInput() {
  if (process.stdin.isTTY) return {}; // run by hand in a terminal: reading stdin would wait for input
  try { const raw = fs.readFileSync(0, 'utf8'); return raw ? JSON.parse(raw) : {}; } catch { return {}; }
}
const input = readInput();

const projectName = path.basename(ROOT);
const progress = readFile('PROGRESS.md');
const parsed = progress ? parseProgress(progress) : null;
const active = parsed ? activeSection(parsed) : null;

console.log('=== PRE-COMPACT STATE ===');
console.log(`Timestamp: ${new Date().toISOString()}`);
console.log(`Project: ${projectName}`);

if (parsed && parsed.counts.total > 0) {
  console.log(`\nProgress: ${summaryLine(parsed.counts)}`);
  if (active) console.log(`Next unfinished section: ${active}`);
  const wip = parsed.stories.filter((s) => s.state === 'in-progress');
  const blocked = parsed.stories.filter((s) => s.state === 'blocked');
  if (wip.length) console.log(`In progress: ${wip.map((s) => s.id).join(', ')}`);
  if (blocked.length) console.log(`Blocked: ${blocked.map((s) => s.id).join(', ')}`);
}

// Build recovery file. Unfinished stories only, and capped: a long PROGRESS.md
// pasted back in full after every compaction costs more context than it saves.
const hasClaude = fs.existsSync(path.join(ROOT, 'CLAUDE.md'));
const wip = parsed ? parsed.unfinished.filter((s) => s.state !== 'pending') : [];
const pending = parsed ? parsed.unfinished.filter((s) => s.state === 'pending') : [];
const shown = pending.slice(0, 15);

const state = [
  '# Compact Recovery State',
  `> Auto-generated at ${new Date().toISOString()}`,
  `> Project: ${projectName}`,
  '',
  '## Resume Instructions',
  'After compaction, read PROGRESS.md to find where you left off.',
  hasClaude ? 'Read CLAUDE.md for project context.' : '',
  '',
  '## Progress',
  parsed && parsed.counts.total > 0 ? summaryLine(parsed.counts) : 'No stories detected',
  active ? `Next unfinished section: ${active}` : '',
  '',
  '## Started or blocked',
  wip.length ? wip.map(describe).join('\n') : 'None',
  '',
  '## Pending',
  shown.length ? shown.map(describe).join('\n') : 'None',
  pending.length > shown.length ? `- …and ${pending.length - shown.length} more in PROGRESS.md` : '',
].filter(Boolean);

// Trackers this session worked with outside <cwd>, and anything frozen.
const localProgress = path.resolve(ROOT, 'PROGRESS.md');
const frozen = [];
if (progress) {
  const why = frozenReason(localProgress, progress, parsed);
  if (why) frozen.push(`- ${localProgress}: ${why}`);
}
const others = [];
for (const file of sessionTrackers({ cwd: ROOT, transcriptPath: input.transcript_path })) {
  if (samePath(file) === samePath(localProgress)) continue;
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch { continue; }
  const p = parseProgress(text);
  const why = frozenReason(file, text, p);
  if (why) frozen.push(`- ${file}: ${why}`);
  const open = p.unfinished.slice(0, 8);
  others.push(`### ${file}`, p.counts.total ? summaryLine(p.counts) : 'No stories detected', ...open.map(describe));
  if (p.unfinished.length > open.length) others.push(`- …and ${p.unfinished.length - open.length} more`);
}
if (others.length) {
  state.push('', '## Other trackers this session worked with', 'Read these too: the plan may live outside the working folder.', ...others);
}
if (frozen.length) {
  state.push('', '## Frozen trackers — fix, do not work around',
    'A tracker must reflect reality: update the states, or move a finished log to history (archive/…-historie.md).', ...frozen);
}
const stateText = state.join('\n');

try {
  fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true });
  fs.writeFileSync(STATE_FILE, stateText);
  console.log(`\nRecovery state saved to: .claude/compact-state.md`);
  if (others.length) console.log(`Trackers from this session: ${others.filter((l) => l.startsWith('### ')).length}`);
  if (frozen.length) console.log(`FROZEN trackers: ${frozen.length}`);
} catch (e) { console.log(`\nFailed to save state: ${e.message}`); }
