# Reference critic: a scored check against the references

The agent that built a page is the worst judge of it. This step puts the build next to its
references and lets judges with no context score it against a bar written as a number. It closes
the gap between "it works" and "it holds up next to the reference".

Adapted from Leon Lin's Cook skill (MIT, https://github.com/Leonxlnx/cook, `references/loop-and-critics.md`
and `target-and-bar.md`). Kept: side-by-side shots, fresh-context critics, a numeric bar, the median and
calibration. Not taken: 8-hour floors, never asking after intake, 12 parallel agents.
Research: `~/.cortex/research/ailabs-taste-cook-design-postup-2026-11-12.md`.

## When

- A page built from references ("like magnetiqbank.com", screenshots, a capture folder), before the operator sees it.
- After every round of fixes on such a page, until the bar is met or the round cap is hit.
- When the operator gives an estimate ("it's about 60%"): recalibrate, then run the next round.

Not for internal tools or admin UI without references. `prvni-uzivatel` (usability) and R2 (code) still run; this step only scores the look.

## Steps

1. **Bar.** Write the bar into `_kritik/ROUNDS.md` in the project before round 1 (template below). Default 8.5 per dimension, which is where good reference sites score. "Top design" from the operator means 9.
2. **Pairs.** Desktop and mobile, the same shots every round:
   ```bash
   node ~/.claude/skills/designer/side-by-side.cjs --ref <url|page|images...> --build <page> --out _kritik/r01/desktop --shots 5
   node ~/.claude/skills/designer/side-by-side.cjs --ref <mobile images or url> --build <page> --out _kritik/r01/mobil --shots 5 --mobile
   ```
   Several `--ref` images are allowed; pass the capture shots, not contact sheets.
3. **Two critics, fresh context, in parallel.**
   - A: an Agent (general-purpose, Sonnet, effort high) that gets only the rubric below and the absolute paths of the pair images.
   - B: Codex, another model family: `codex exec --skip-git-repo-check --sandbox read-only -i <pair-01.png> -i <pair-02.png> ... - < rubric.txt`.
   - Neither gets the brief, the code, who built it, how long it took or your own score.
   - If the critics differ by more than 1.0 on a dimension, add a third critic (another Sonnet agent) for that round.
4. **Score.** Median per dimension across critics, then add the calibration offset. Log raw and calibrated numbers. A number is "measured" only if a command produced it; critic scores are "eyeballed".
5. **Fix.** Operator feedback first, then the weakest dimension in the weakest shot. Fix in depth, re-shoot the same pairs, run the critics again.
6. **Stop** when every dimension meets the bar after calibration, or after round 3 (the review round cap): then stop and tell the operator what is still below the bar and why the approach is not getting there.

## Calibration

Models rate work too high, critics included. The operator's estimate is the truth: "about 60%" on a page the critics put at 8.4 means an offset of 6.0 − 8.4 = −2.4. Write it into ROUNDS.md and add it to every later median until the operator gives a new estimate. Report calibrated numbers to the operator, never raw ones.

## Rubric (give it to every critic as is, fill in the bar)

```text
You are a strict art director seeing this work for the first time.
Each image shows a REFERENCE on the left and a BUILD on the right. The build is meant to reach the
reference's quality and feel in its own style, not to copy its layout.
Score the BUILD from 1 to 10 on each dimension. 10 = it would hold up next to the reference on a
design award site. The reference itself would score about 8.5. The bar is [BAR].
- layout: composition, spacing, rhythm, alignment, how the first screen is filled
- type: typefaces, scale, hierarchy, line length
- color: palette, contrast, light, how restrained the accent is
- components: buttons, cards, forms, icons, images, how finished they look
- detail: density and care near and far, nothing generic or unfinished
- ai-look: 10 = nothing reads as machine-made; lower for template tells (labels above every
  heading, glowing blobs, numbered 01/02/03 steps, generic gradient heroes, purple or beige defaults)
Then list the 3 biggest gaps: which image, where on it, what is wrong, what to change.
End with the single weakest area. Answer in exactly this format:
layout N, type N, color N, components N, detail N, ai-look N
gaps: 1) ... 2) ... 3) ...
weakest: ...
```

Optional blind test: show one critic a reference shot and a build shot without labels and ask which one was made by an AI agent and why. A confident, correct answer names the next focus.

## `_kritik/ROUNDS.md` template

```markdown
# Kritik: <project>
References: <url or folder>   Bar: 8.5 per dimension   Calibration offset: 0 (no estimate yet)

| Round | Date | Critics | layout | type | color | components | detail | ai-look | Weakest | Fixed next |
|---|---|---|---|---|---|---|---|---|---|---|
| r01 | 2026-11-12 | Sonnet, Codex | 7.0 (raw 7.0) | ... | ... | ... | ... | ... | ... | ... |

## Operator estimates
- <date>: "<exact words>" → offset <n>
```
