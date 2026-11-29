# Audit mode — declutter an existing product UI

Use when the UI already exists and the complaint is "too much", "messy",
"is the design OK?", "polish it all" — not "design me something new".
No worktrees, no variants, no new palette: the design system is given, the
job is to remove and re-weight. Output is edits in place plus before/after
evidence.

Origin: myTeam ticket modal, 2026-10-19 — 242 words and 22 buttons on a card
with zero messages; status shown three times. The fixes below cut it roughly
in half and two interaction bugs surfaced only when clicking, not in
screenshots.

## A1 — Capture (every screen, real data)

1. List the routes/views from the router, not from memory. Open each in the
   browser (Chrome DevTools MCP) at desktop width with seeded data, plus the
   main dialog/modal states.
2. Per view, measure — numbers make "too much" discussable:
   ```js
   // evaluate_script on the view or dialog root
   (root) => ({
     words: root.innerText.split(/\s+/).length,
     buttons: root.querySelectorAll('button').length,
     scroll: [root.scrollHeight, root.clientHeight],
   })
   ```
3. Screenshot each (JPEG, viewport) and keep them as the "before" set.

## A2 — Heuristic pass

Every finding needs the screen and the concrete instance ("status: under
title, in properties, and as 11 stage pills"). No instance, no finding.

| # | Check | Typical fix |
|---|---|---|
| 1 | Same fact shown more than once on one screen | Keep the one where it is acted on; drop the rest |
| 2 | Explainer sentences (how the UI works, why a rule exists) | Tooltip on the label, onboarding guide, or docs. Keep text only if it changes a decision now |
| 3 | Empty sections with a heading, "0" counts, lists of what *could* be enabled | Hide; leave a single small "+ Add" action |
| 4 | More than one primary action; ambiguous or destructive action next to window close (✕) | One primary per view; separate ticket actions from window controls (divider, clearer label) |
| 5 | Badges/chips louder than titles; card inside card inside card | Chip at row scale (~12px pill); remove one container level |
| 6 | Label stacked above value in a narrow side column; form-height controls inside a property list | Label and value on one row (Linear pattern); compact control height |
| 7 | The same sentence repeated on every row; "owner: me" on my own items | Shorten to the variable part ("in 3 h escalates"), show owner only when it is someone else |
| 8 | Language: plural/declension errors (Czech 1 / 2–4 / 5+), numbers that disagree between screens | Plural helper; one definition of the count, or state the split ("5 open · 1 in dev") |
| 9 | Fixed regions (composer, footer, sticky bars) taking >15% of the viewport while idle | Collapse to one line until used |
| 10 | Toggle/segmented control with a single available option | Hide it |
| 11 | A row of N pills to pick one of N states (pipelines, statuses) | Select with groups next to the properties + one "Move to: next" primary button |

## A3 — Report, then act

Plain-language list, ranked by how much it costs the user daily. If the user
already asked to fix ("vylaď to", "polish it"), go straight to A4 and report
at the end; otherwise ask once.

## A4 — Fix in place

- Components only from the existing design system; no new tokens or colors.
- Keep every `data-testid`. When a control changes type (pills → select),
  update how tests interact (open, then pick), not what they assert.
- Moving text to a tooltip is not deleting it — the information stays one
  hover away. Never drop information a user needs to decide.
- Copy: shorter, same meaning. For a larger copy pass use `ux-copywriter`.
- Update the feature docs/scenarios that describe the old UI.

## A5 — Verify by clicking, not by looking

Screenshots only prove what you drew. These broke in practice and were
caught only by clicking or E2E:

- **Layout shift on focus.** A field that expands on `:focus-within` makes
  sibling buttons jump on mousedown → the click lands elsewhere. Expand only
  on the field's own `:focus` (or on content), never on the whole group.
- **Portaled popovers under modals.** Radix/cmdk popovers render into
  `body` with `z-index: auto` → they sit under a modal and cannot be
  clicked. Give the popper wrapper a z-index above the modal.
- Escape / click-outside while a popover or a dirty form is open must not
  close the parent dialog.
- Run the affected E2E specs; run the whole suite only when the change is
  global (shared CSS, chip size, copy helpers).

## A6 — Evidence

Before/after screenshots of each changed view and the A1 numbers next to
each other. One commit per coherent pass (e.g. "dialog", then "rest of app"),
message lists what moved where and how it was verified.

## Anti-patterns

- Redesigning the brand or palette when the complaint is density.
- Spawning variant worktrees for a declutter — there is one right answer
  per finding, and it is usually removal.
- Replacing text with icons nobody can read; prefer fewer words over no words.
- "Fixing" by shrinking font sizes globally — hierarchy, not size, is the problem.
