/**
 * Trackers the session actually works with, and which of them are frozen.
 *
 * Shared by pre-compact.cjs and session-start.cjs. Why it exists (9. 11. 2026):
 *
 *   1. pre-compact read only <cwd>/PROGRESS.md. The session had moved into the
 *      memory folder while the plan lived in
 *      a client folder (clients/<name>/PLAN-kosik.md), so the
 *      recovery state said "No stories detected".
 *   2. Another project's PROGRESS.md had carried a "ZASTARALÉ — zamrzlé" banner
 *      since June. Nothing flagged it; David: "nic nesmí být zamrzlé nikde
 *      v našich procesech".
 *
 * A tracker is PROGRESS.md, PROGRESS-<x>.md or PLAN-<x>.md. The session's own
 * trackers are the ones it wrote or edited, read from the tail of the
 * transcript (the whole file can be hundreds of MB; hooks have seconds).
 */
'use strict';

const fs = require('fs');
const path = require('path');

const TRACKER = /(?:^|[\\/])(PROGRESS(?:-[\w.-]+)?|PLAN-[\w.-]+)\.md$/i;
// History is allowed to stand still; a tracker is not.
// A history folder, or a file named so (PROGRESS-historie.md); "chat-history-app/PLAN-x.md" is a live tracker.
const HISTORY = /[\\/](archive|archiv|historie|history)[\\/]|(?:^|[\\/])[^\\/]*(historie|history)[^\\/]*$/i;
// A banner is written in capitals ("ZASTARALÉ — zamrzlé u 2. session"); a sentence that merely
// mentions frozen trackers ("Zamrzlý tracker hlásí hook") is not one, so no /i.
const FROZEN_MARK = /\b(ZASTARAL\w*|ZAMRZL\w*|STALE|FROZEN|OUTDATED|DEPRECATED)\b/;
const DAY = 864e5;

/** Comparison key for a path: case-insensitive on Windows. */
function samePath(p) {
  const r = path.resolve(p);
  return process.platform === 'win32' ? r.toLowerCase() : r;
}

function isTracker(p) {
  return TRACKER.test(p) && !HISTORY.test(p);
}

function mtime(p) {
  try { return fs.statSync(p).mtimeMs; } catch { return 0; }
}

/** Last `bytes` of a file as utf8 (a cut multibyte char at the start is harmless). */
function tail(file, bytes) {
  let fd;
  try {
    const size = fs.statSync(file).size;
    const len = Math.min(size, bytes);
    const buf = Buffer.alloc(len);
    fd = fs.openSync(file, 'r');
    fs.readSync(fd, buf, 0, len, size - len);
    return buf.toString('utf8');
  } catch {
    return '';
  } finally {
    if (fd !== undefined) try { fs.closeSync(fd); } catch { /* */ }
  }
}

/**
 * <cwd>/PROGRESS.md plus every tracker the transcript shows as written or
 * edited, newest first, at most `limit`.
 */
function sessionTrackers({ cwd, transcriptPath, tailBytes = 32 * 1024 * 1024, limit = 5 } = {}) {
  const found = new Map(); // keyed by samePath(): Windows mixes "c:\" and "C:\" for the same file
  const add = (p) => { const r = path.resolve(p); found.set(samePath(r), r); };
  const local = cwd && path.join(cwd, 'PROGRESS.md');
  if (local && fs.existsSync(local)) add(local);
  if (transcriptPath && fs.existsSync(transcriptPath)) {
    const text = tail(transcriptPath, tailBytes);
    // written or edited only: a tracker the session merely read is not one it works on
    const re = /"name"\s*:\s*"(?:Write|Edit|MultiEdit)"\s*,\s*"input"\s*:\s*\{\s*"file_path"\s*:\s*"((?:[^"\\]|\\.)+?\.md)"/g;
    let m;
    while ((m = re.exec(text))) {
      let p;
      try { p = JSON.parse(`"${m[1]}"`); } catch { continue; }
      if (isTracker(p) && fs.existsSync(p)) add(p);
    }
  }
  return [...found.values()].sort((a, b) => mtime(b) - mtime(a)).slice(0, limit);
}

/**
 * Why a tracker counts as frozen, or null. Two signs: a banner in its first
 * lines that says so, or unfinished stories untouched for `days`.
 */
function frozenReason(file, text, parsed, { now = Date.now(), days = 7 } = {}) {
  const head = String(text || '').split('\n').slice(0, 15).join('\n');
  const mark = head.match(FROZEN_MARK);
  if (mark) return `hlavička říká „${mark[1]}“`;
  const open = parsed ? parsed.unfinished.length : 0;
  const age = Math.floor((now - mtime(file)) / DAY);
  if (open && age >= days) return `${open} nedokončených bodů a ${age} dní beze změny`;
  return null;
}

module.exports = { sessionTrackers, frozenReason, isTracker, samePath };
