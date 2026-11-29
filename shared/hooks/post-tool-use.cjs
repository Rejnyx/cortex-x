/**
 * Post-Tool-Use — Global Hook (journal writer)
 * Appends one JSONL entry per tool call to {cortex_root}/journal/YYYY-MM-DD-<project-slug>.jsonl
 *
 * Schema: {ts, project, tool, duration_ms, ok, summary, error?, file?}
 * Privacy: never logs file contents, user input, API responses, or secrets.
 *          Only metadata: tool name, short summary, file path, error message.
 *
 * Failure-isolated: all errors swallowed, always exit 0.
 * See journal/README.md for schema + privacy contract.
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { redact, truncate, homeStrip, singleLine, validateCortexHome } = require('./_lib/redact.cjs');
const { recordUsage, isBudgetDisabled } = require('./_lib/budget.cjs');
const { check: checkSlop, format: formatSlop, isProseFile } = require('./_lib/slop.cjs');

const CWD = process.cwd();

// ---- Silent error log (observability for catch-swallowed failures) ----
// Writes one redacted line to {cortex_root}/.hook-errors.log on caught failures.
// Rotates: truncates to last ~4KB when file exceeds 16KB. Never throws.
const ERRLOG_MAX = 16 * 1024;
const ERRLOG_KEEP = 4 * 1024;
function logErr(cortexRoot, where, err) {
  if (!cortexRoot) return;
  try {
    const file = path.join(cortexRoot, '.hook-errors.log');
    try {
      const st = fs.statSync(file);
      if (st.size > ERRLOG_MAX) {
        const buf = fs.readFileSync(file);
        // Cut to last KEEP bytes, then advance to next newline so we never
        // leave a half-line at the top (log parsers expect one entry per line).
        let tail = buf.slice(Math.max(0, buf.length - ERRLOG_KEEP));
        const nl = tail.indexOf('\n');
        if (nl >= 0 && nl < tail.length - 1) tail = tail.slice(nl + 1);
        fs.writeFileSync(file, tail, { mode: 0o600 });
      }
    } catch {}
    const raw = err && err.message ? err.message : String(err);
    // CRITICAL: redact before writing — error messages from JSON.parse etc.
    // can contain raw tool_input with Bearer tokens, passwords, provider keys.
    const safe = truncate(redact(singleLine(raw)), 300);
    const line = `${new Date().toISOString()} [post-tool-use] ${where}: ${safe}\n`;
    fs.appendFileSync(file, line, { mode: 0o600 });
  } catch {}
}

// ---- cortex-x location ----
// CORTEX_HOME env var honored first (ship-ready.md env var table);
// then the canonical candidate list.
function resolveCortexRoot() {
  // CORTEX_HOME honored only if it passes signature + $HOME-containment checks.
  const envHome = validateCortexHome(process.env.CORTEX_HOME);
  if (envHome) return envHome;
  const candidates = [
    path.join(os.homedir(), 'cortex-x'),
    path.join(os.homedir(), 'Desktop', 'APPs', 'cortex-x'),
    path.join(os.homedir(), '.cortex-x'),
  ];
  for (const p of candidates) {
    try { if (fs.statSync(p).isDirectory()) return p; } catch {}
  }
  return null;
}

// ---- Project slug (mirrors session-start.cjs logic) ----
function slugify(s) {
  let out = String(s || '')
    .replace(/^@[^/]+\//, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  // Windows reserved names — prefix to avoid write failure
  if (/^(con|aux|nul|prn|com[1-9]|lpt[1-9])$/i.test(out)) out = 'p-' + out;
  return out || 'unknown';
}

function getProjectSlug() {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(CWD, 'package.json'), 'utf8'));
    if (pkg && typeof pkg.name === 'string') return slugify(pkg.name);
  } catch {}
  return slugify(path.basename(CWD));
}

// ---- Per-tool summary extraction ----
function buildSummary(toolName, ti) {
  ti = ti || {};
  switch (toolName) {
    case 'Bash':
      return truncate(redact(ti.command || ''), 120);
    case 'Edit':
    case 'Write':
    case 'Read':
    case 'NotebookEdit':
      return ''; // file field carries location; no other metadata
    case 'Grep': {
      const pat = ti.pattern || '';
      const loc = ti.path ? ` in ${ti.path}` : '';
      return truncate(redact(`${pat}${loc}`), 120);
    }
    case 'Glob':
      return truncate(ti.pattern || '', 120);
    case 'WebFetch':
      return truncate(redact(ti.url || ''), 120); // URL redacted for token query strings
    case 'WebSearch':
      return truncate(redact(ti.query || ''), 120);
    case 'Agent':
    case 'Task':
      return truncate(ti.description || ti.subagent_type || '', 120);
    case 'Skill':
      return truncate(ti.skill || '', 80);
    case 'ScheduleWakeup':
      return `${ti.delaySeconds || ''}s`;
    default:
      return '';
  }
}

function extractFile(toolName, ti) {
  ti = ti || {};
  if (toolName === 'Edit' || toolName === 'Write' || toolName === 'Read') {
    return ti.file_path ? homeStrip(ti.file_path) : null;
  }
  if (toolName === 'NotebookEdit') {
    return ti.notebook_path ? homeStrip(ti.notebook_path) : null;
  }
  return null;
}

// ---- Success / error detection ----
// Returns true/false/null. null = ambiguous (no success/error signal in payload).
function detectOk(data) {
  const tr = data.tool_response || data.toolResponse;
  if (!tr || (typeof tr === 'object' && !Array.isArray(tr) && Object.keys(tr).length === 0)) {
    if (data.error) return false;
    return null;
  }
  if (typeof tr.is_error === 'boolean') return !tr.is_error;
  if (typeof tr.success === 'boolean') return tr.success;
  if (tr.error) return false;
  if (data.error) return false;
  return true;
}

function extractError(data) {
  const tr = data.tool_response || data.toolResponse || {};
  const raw = (tr && (tr.error || tr.error_message)) || data.error || '';
  if (!raw) return '';
  let str;
  if (typeof raw === 'string') {
    str = raw;
  } else if (raw instanceof Error) {
    str = raw.message || String(raw);
  } else {
    // Defensive stringify — tolerate circular refs
    try {
      const seen = new WeakSet();
      str = JSON.stringify(raw, (_k, v) => {
        if (typeof v === 'object' && v !== null) {
          if (seen.has(v)) return '[circular]';
          seen.add(v);
        }
        return v;
      });
    } catch {
      str = String(raw);
    }
  }
  // First line only — error messages often echo full user content / API bodies
  str = str.split(/\r?\n/)[0];
  return truncate(redact(str), 200);
}

// ---- Sanitize session id for use in filenames ----
function hashSessionId(sessionId) {
  if (!sessionId) return '';
  return crypto.createHash('sha1').update(String(sessionId)).digest('hex').slice(0, 12);
}

function stateFilePath(sessionHash) {
  return path.join(os.tmpdir(), `cortex-pending-${sessionHash}.jsonl`);
}

// ---- Review-session marker (consumed by pre-commit-review-gate.cjs) ----
// When an adversarial review agent fires, drop a session-scoped flag so the
// commit gate can tell "review ran this session" deterministically (vs. trying
// to reconstruct it from the journal). Touch-only; content is the timestamp.
// Roster is SSOT in _lib/review-agents.cjs (shared with the gate).
const REVIEW_AGENT_SET = new Set(require('./_lib/review-agents.cjs').REVIEW_AGENTS);
function reviewMarkerPath(sessionHash) {
  return path.join(os.tmpdir(), `cortex-review-${sessionHash}.flag`);
}

// ---- Duration correlation (reads + mutates PreToolUse stack file) ----
// State file is JSONL stack; each PreToolUse appends one line. PostToolUse
// matches the last entry for this tool_name, removes it, computes duration.
function readPendingDuration(sessionHash, toolName) {
  if (!sessionHash) return null;
  const file = stateFilePath(sessionHash);
  let lines;
  try { lines = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean); }
  catch { return null; }

  // Walk from newest to oldest — matches parallel tool calls LIFO-ish
  for (let i = lines.length - 1; i >= 0; i--) {
    let entry;
    try { entry = JSON.parse(lines[i]); } catch { continue; }
    if (entry && entry.tool === toolName && typeof entry.ts === 'number') {
      const duration = Math.max(0, Date.now() - entry.ts);
      lines.splice(i, 1);
      // Rewrite file without the matched line
      try {
        if (lines.length === 0) fs.unlinkSync(file);
        else fs.writeFileSync(file, lines.join('\n') + '\n', { encoding: 'utf8', mode: 0o600 });
      } catch {}
      return duration;
    }
  }
  return null;
}

// ---- Secure append helper (0600 perms on Unix) ----
function secureAppend(file, data) {
  const flags = fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_APPEND;
  const fd = fs.openSync(file, flags, 0o600);
  try { fs.writeSync(fd, data); } finally { fs.closeSync(fd); }
}

// ---- AI-slop check of written prose ----
function slopNote(toolName, ti) {
  const file = ti.file_path || ti.path || '';
  if (!isProseFile(file)) return '';
  let text = '';
  if (toolName === 'Write') text = ti.content || '';
  else if (toolName === 'Edit') text = ti.new_string || '';
  else if (toolName === 'MultiEdit') text = (ti.edits || []).map((e) => e.new_string || '').join('\n');
  if (!text) return '';
  // an edit carries no file header, so the opt-out is read from the file itself
  try {
    const head = fs.readFileSync(file, 'utf8').split('\n').slice(0, 5).join('\n');
    if (/slop-check:\s*off/i.test(head)) return '';
  } catch {}
  const hits = checkSlop(text);
  if (!hits.length) return '';
  const where = toolName === 'Write' ? '' : ' (řádky jsou v nově vloženém textu)';
  return `${formatSlop(hits, path.basename(file))}${where}\nPřepiš to, než text někdo uvidí.`;
}

// ---- Main ----
let input = '';
const MAX_INPUT = 256 * 1024;
process.stdin.setEncoding('utf8');
process.stdin.on('error', () => process.exit(0));
process.stdin.on('data', chunk => {
  if (input.length + chunk.length > MAX_INPUT) { process.exit(0); return; }
  input += chunk;
});
process.stdin.on('end', () => {
  try {
    const data = JSON.parse(input || '{}');
    const toolName = data.tool_name || data.toolName || '';
    if (!toolName) { process.exit(0); return; }

    const sessionHash = hashSessionId(data.session_id || data.sessionId || '');
    const ti = data.tool_input || data.toolInput || {};

    // Mark the session as reviewed when an adversarial review agent fires.
    // Placed BEFORE the cortexRoot early-exit (and the zero-signal exit) so the
    // marker is recorded even in a non-cortex-install cwd — it is session state
    // in os.tmpdir(), independent of the cortex repo. Consumed by
    // pre-commit-review-gate.cjs.
    if ((toolName === 'Agent' || toolName === 'Task') && sessionHash) {
      const sub = String(ti.subagent_type || '').toLowerCase();
      if (REVIEW_AGENT_SET.has(sub)) {
        try { fs.writeFileSync(reviewMarkerPath(sessionHash), new Date().toISOString(), { mode: 0o600 }); } catch {}
      }
    }

    // AI-slop check on prose Claude just wrote (David 31. 10. 2026: "ať se tohle už nikdy v celém PC
    // neděje"). Only the new text, so an edit does not drag up old lines; findings go back to Claude as
    // context, nothing is blocked. Rules: standards/writing.md, patterns: _lib/slop.cjs.
    try {
      const note = slopNote(toolName, ti);
      if (note) fs.writeSync(1, JSON.stringify({ hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: note } }));
    } catch {}

    // Research and memory go into the ~/.cortex git archive (index, mirror, commit), so nothing written
    // there can be lost and there is always something to point to (David 9. 11. 2026). _lib/archiv.cjs.
    // The git work runs detached: a commit that outlives the hook timeout would be killed and leave index.lock.
    const archiv = (args) => {
      try {
        const c = require('child_process').spawn(process.execPath, [path.join(__dirname, '_lib', 'archiv.cjs'), ...args],
          { detached: true, stdio: 'ignore', windowsHide: true });
        c.on('error', () => {});
        c.unref();
      } catch {}
    };
    if (/^(Write|Edit|MultiEdit)$/.test(toolName)) {
      const file = ti.file_path || ti.path || '';
      try { if (require('./_lib/archiv.cjs').druh(file)) archiv(['--soubor', file]); } catch {}
    } else if (toolName === 'Bash' || toolName === 'PowerShell') {
      // a shell edit (python, sed, cp) into research or memory bypasses Write/Edit: catch up in full.
      // Only for commands that can write; `ls memory/` or `grep … MEMORY.md` must not start a sync.
      const cmd = String(ti.command || '');
      const writes = /[^2&]>|\btee\b|\bcp\b|\bmv\b|\brm\b|\bsed\s+-i|\bpython|\bnode\b|Copy-Item|Move-Item|Remove-Item|Set-Content|Add-Content|Out-File|New-Item/i;
      if (/\.cortex[\\/]+research|[\\/]memory[\\/]|MEMORY\.md/i.test(cmd) && writes.test(cmd)) archiv(['--vse', 'archiv: zmena pres shell']);
    }

    const cortexRoot = resolveCortexRoot();
    if (!cortexRoot) { process.exit(0); return; }

    const slug = getProjectSlug();

    const now = new Date();
    const summary = buildSummary(toolName, ti);
    const file = extractFile(toolName, ti);
    const ok = detectOk(data);
    const err = extractError(data);

    // Skip zero-signal entries — pollutes evolve mining
    if (!summary && !file && !err && ok !== false) { process.exit(0); return; }

    const entry = {
      ts: now.toISOString(),
      project: slug,
      tool: toolName,
      duration_ms: readPendingDuration(sessionHash, toolName),
      ok,
      summary,
    };
    if (file) entry.file = file;
    if (err) entry.error = err;

    const journalDir = path.join(cortexRoot, 'journal');
    try { fs.mkdirSync(journalDir, { recursive: true, mode: 0o700 }); } catch {}

    const yyyy = now.getUTCFullYear();
    const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(now.getUTCDate()).padStart(2, '0');
    const journalFile = path.join(journalDir, `${yyyy}-${mm}-${dd}-${slug}.jsonl`);

    try {
      secureAppend(journalFile, JSON.stringify(entry) + '\n');
    } catch (e) {
      logErr(cortexRoot, 'secureAppend', e);
    }

    // Auto-orchestration budget tracking: append row to .budget.jsonl for any
    // tool that bills tokens (Agent/Task subagents, WebSearch, WebFetch when
    // usage metadata is exposed by Claude Code). Fail-silent if no usage
    // surfaces — the observability layer must never break a session.
    // Skipped entirely on flat-subscription installs (CORTEX_BUDGET_DISABLED=1).
    if (!isBudgetDisabled() && (toolName === 'Agent' || toolName === 'Task' || toolName === 'WebSearch' || toolName === 'WebFetch')) {
      try {
        const tr = data.tool_response || data.toolResponse || {};
        const usage = tr.usage || tr.token_usage || {};
        const inputTok =
          Number(usage.input_tokens) ||
          Number(usage.prompt_tokens) ||
          Number(tr.input_tokens) ||
          0;
        const outputTok =
          Number(usage.output_tokens) ||
          Number(usage.completion_tokens) ||
          Number(tr.output_tokens) ||
          0;
        const totalTok = Number(usage.total_tokens) || Number(tr.total_tokens) || 0;
        if (inputTok || outputTok || totalTok) {
          // If only total is exposed, assume 70/30 input/output split
          // (approximation — Anthropic multi-agent paper cites this as typical).
          const i = inputTok || Math.round(totalTok * 0.7);
          const o = outputTok || Math.round(totalTok * 0.3);
          recordUsage(cortexRoot, {
            session_id: data.session_id || data.sessionId || 'unknown',
            model: tr.model || usage.model || 'unknown',
            input_tokens: i,
            output_tokens: o,
            operation: toolName,
          });
        }
      } catch (e) {
        logErr(cortexRoot, 'recordUsage', e);
      }
    }

    process.exit(0);
  } catch (e) {
    try { logErr(resolveCortexRoot(), 'main', e); } catch {}
    process.exit(0);
  }
});
