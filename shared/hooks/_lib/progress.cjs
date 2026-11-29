/**
 * PROGRESS.md parser — shared by session-start.cjs and pre-compact.cjs.
 *
 * Both hooks used to carry their own copy of this and both got HOPR wrong in
 * the same three ways:
 *
 *   1. A finished phase is only recognised by the word "done" or a ✅, so the
 *      Czech heading "### Fáze 1 uzavřena 2026-09-09" read as active — and
 *      because the scan stops at the first active heading, everything after it
 *      was invisible.
 *   2. Every table row counted as a story, so the summary table under that
 *      heading ("| Vrstva | Stav |", rows like "| pgTAP | 34 testů |") became
 *      five stories, none of them done → "Progress: 0/5 stories".
 *   3. The state was matched anywhere in the row, so a description mentioning
 *      "done" would mark the story done.
 *
 * So don't look for the active section at all. A story row is one whose LAST
 * cell is a state keyword and nothing else; that single rule ignores prose
 * tables, and the section a story sits under is whatever heading or bold label
 * came last. Counts then cover the whole file instead of one guessed section.
 */

/** Legend per the global standard: pending / in-progress / done / blocked. */
const STATES = {
  done: 'done',
  hotovo: 'done',
  hotové: 'done',
  complete: 'done',
  completed: 'done',
  '✅': 'done',
  '✓': 'done',
  '☑': 'done',
  '[x]': 'done',
  pending: 'pending',
  todo: 'pending',
  planned: 'pending',
  čeká: 'pending',
  '⬜': 'pending',
  '[ ]': 'pending',
  'in-progress': 'in-progress',
  'in progress': 'in-progress',
  wip: 'in-progress',
  probíhá: 'in-progress',
  blocked: 'blocked',
  blokováno: 'blocked',
  zablokováno: 'blocked',
};

/** A finished section says so in its heading; the words differ per project. */
// \b is ASCII-only in JS, so "hotový" never matched: word edges are letters/digits in any script (u flag).
const CLOSED = /(?<![\p{L}\d])(done|closed|completed?|uzavřen[aoáý]?|hotov[aoáý]?|dokončen[aoáý]?)(?![\p{L}\d])|[✅✓☑]/iu;

const strip = (s) => s.replace(/\*\*|__|`|~~/g, '').trim();

/** Both `### Heading` and a `**Bold label**` line start a section here. */
function sectionTitle(line) {
  const heading = line.match(/^#{2,4}\s+(.+)$/);
  if (heading) return strip(heading[1]);
  const bold = line.match(/^\*\*(.+?)\*\*(.*)$/);
  // A bold sentence is not a label. Two ways to tell them apart, both needed:
  //   "**Pozor na pořadí.** Program ambasadorů…"  — the bold part ends in
  //     punctuation, so it is a sentence opener, not a name.
  //   "**Proč to má přednost** (Davidovo…): šel nedávno na túru…" — the tail
  //     runs on past its own parenthesis, so the line is prose.
  // A real label is bold alone, optionally followed by one parenthetical that
  // either closes at the end of the line or wraps onto the next one:
  //   "**Mapa a vrcholy** (rozhodnuto s Davidem 2026-09-15)"
  if (bold && !/[.:!?]$/.test(bold[1].trim()) && /^\s*(\([^)]*\)?)?$/.test(bold[2])) {
    return strip(bold[1] + bold[2]);
  }
  return null;
}

function stateOf(cell) {
  const v = strip(cell).toLowerCase();
  return Object.hasOwn(STATES, v) ? STATES[v] : null; // a cell reading "constructor" is not a state
}

/**
 * @returns {{stories: Array<{id, state, section, text}>, counts: object,
 *            unfinished: Array, sections: Array<{title, closed}>}}
 */
function parseProgress(text) {
  const stories = [];
  const sections = [];
  let section = null;

  for (const raw of (text ?? '').split('\n')) {
    const line = raw.trim();

    const title = sectionTitle(line);
    if (title) {
      section = { title, closed: CLOSED.test(title) };
      sections.push(section);
      continue;
    }

    if (line.startsWith('|')) {
      const cells = line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|'); // trailing pipe is optional in markdown
      if (cells.length < 2) continue;
      const state = stateOf(cells[cells.length - 1]);
      if (!state) continue; // header row, separator, or a prose table
      stories.push({
        id: strip(cells[0]) || '?',
        state,
        section: section?.title ?? null,
        text: strip(cells[1] ?? '').slice(0, 120),
      });
      continue;
    }

    // Checklist projects: "- [ ] thing" / "- [x] thing".
    const box = line.match(/^[-*]\s+\[([ xX])\]\s*(.+)$/);
    if (box) {
      stories.push({
        id: strip(box[2]).slice(0, 40),
        state: box[1].trim() ? 'done' : 'pending',
        section: section?.title ?? null,
        text: strip(box[2]).slice(0, 120),
      });
    }
  }

  const counts = { total: stories.length, done: 0, pending: 0, 'in-progress': 0, blocked: 0 };
  for (const s of stories) counts[s.state] += 1;

  return {
    stories,
    counts,
    unfinished: stories.filter((s) => s.state !== 'done'),
    sections,
  };
}

/**
 * The section worth naming: the first one that still has unfinished stories
 * and isn't marked closed. Closed sections are skipped even when something
 * was left in them — "Nezavřené z fáze 1" is a note, not the current work.
 */
function activeSection(parsed) {
  for (const s of parsed.unfinished) {
    if (!s.section) continue;
    const sec = parsed.sections.find((x) => x.title === s.section);
    if (sec && !sec.closed) return s.section;
  }
  return null;
}

/** One line for the hook output: "205 stories — 153 done, 45 pending, …". */
function summaryLine(counts) {
  const parts = [];
  if (counts.done) parts.push(`${counts.done} done`);
  if (counts.pending) parts.push(`${counts.pending} pending`);
  if (counts['in-progress']) parts.push(`${counts['in-progress']} in-progress`);
  if (counts.blocked) parts.push(`${counts.blocked} blocked`);
  return `${counts.total} stories${parts.length ? ` — ${parts.join(', ')}` : ''}`;
}

module.exports = { parseProgress, activeSection, summaryLine, STATES };
