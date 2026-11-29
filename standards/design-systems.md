<!-- Rule 3 (Process). The engineering side of design: token discipline + drift
     reconciliation + CSS-over-a-platform-you-don't-control. Complements
     visual-taste.md (aesthetic judgment) and the designer skill (greenfield
     creation). Born from brownfield UI-polish work where a runtime-driven
     platform is styled purely via injected CSS. -->

# Design systems (token discipline + brownfield reconciliation)

> **Rule 3 · Process.** `visual-taste.md` judges whether it *looks* right;
> `designer` skill *creates* from scratch; **this standard keeps an existing UI
> internally coherent** as it grows — the engineering half of design. A drift
> failure is a warning, not a merge-block, but it compounds: patch #26 on an
> ad-hoc pile is how a UI ends up "consistently inconsistent".

## When this fires

- You've added ≥3 incremental style patches to the same surface and primitives are diverging.
- You inherited a UI (brownfield) and need it coherent + modern, not rebuilt.
- You style a **runtime/platform you don't control** (design-config JSON, injected `<style>`, a themeable widget) — you can't touch the component, only its CSS.
- A "polish" or "modernize" request that's really "make N screens feel like one system".

## 1. The token contract (SSOT for shape)

Never scatter raw radius/border/spacing literals across patches. Define a **role-based** scale once, consume via `var()` everywhere. Group by role, not by pixel value (R1: core → semantic tokens; group by shortest side; name pill shapes separately).

```css
:root{
  --r-control: 0.75rem;  /* inputs, rows, selects, togg“able” list items, small buttons */
  --r-card:    1.25rem;  /* cards, sections, containers */
  --r-pill:    999px;    /* steppers, segmented toggles, badges, tags, chips */
  --r-check:   0.5rem;   /* checkboxes */
  --bd:        1.5px;    /* one border weight everywhere (thin chips 1px + small checkboxes 2px = documented exceptions) */
  --bd-color:  var(--color-border);
  --sel-tint:  color-mix(in srgb, var(--color-primary) 7%, transparent); /* multi-select row highlight */
  --motion:    0.18s;
}
```

Rules:
- **One scale per surface.** Mirrors visual-taste's *Shape consistency lock* — mixed radii only under a documented rule, followed everywhere.
- **Change = one line.** If you edit a radius in two places, you don't have a token — you have drift.
- **Border weight is a token too.** `1 / 1.5 / 2px` mixed reads as three systems. Pick one; document the exceptions.

## 2. Selected-state hierarchy (the pattern people get wrong)

Selection is not one visual — it's **two**, by cardinality. Encoding both the same way flattens meaning; encoding them ad-hoc looks random.

| Control | Meaning | Treatment |
|---|---|---|
| **Single-select, high-commitment** (segmented toggle, tip tile, payment-mode pill) | "this is THE choice" | **full accent fill + inverse text** (+ a second channel — checkmark/dot — for WCAG 1.4.1, never color alone) |
| **Multi-select row / list item** (add-ons, options, filters) | "one of several toggled" | **subtle `--sel-tint` bg + accent border/edge**, not a full fill |

Color belongs on **the primary action + the selected state only**. A UI where every row is filled has no focal point.

## 3. Surface treatment: filled vs flat-hairline

Two coherent idioms — pick one per surface, don't blend three:

- **Soft-filled** — every input/row on a low-contrast fill (`--color-background-low-gray`), transparent border, rounded. Warmer, "app-like".
- **Flat-hairline** *(trend-forward, "Wolt/Uber")* — rows transparent, separated by a 1px divider; icon in a neutral circle; selected row gets a soft gradient tint pill; generous whitespace. Lighter, more editorial.

The failure mode is **mixing** — filled payment rows + outlined tip boxes + filled form fields on one screen = three surfaces for the same primitive. Decide, apply everywhere. Modernizing usually means **removing** weight (fills, borders, boxes) and **adding** whitespace + type hierarchy — not adding decoration.

## 4. Styling a platform you don't control (CSS-only)

When the component is owned by a runtime/vendor and all you have is injected CSS:

- **Target stable hooks** — `data-testid` / semantic classes, not generated class hashes.
- **Scope shared components.** One selector may back several use-cases (a tabs primitive used for product tabs *and* a delivery switch *and* a modal). A global override hits all three — scope to the container (`[data-testid='…-box'] .tabs__…`).
- **`!important` is expected** here (inline/utility CSS from the platform has high specificity) — but keep it in *named, commented* blocks so it's auditable, not sprinkled.
- **Know the CSS/platform boundary.** Text injection (eyebrow labels, always-on states that need a prop), force-expanding a collapsed control, real logic — those are **platform-asks**, not CSS. Log them explicitly (a "fix at source" list) instead of faking them; silent CSS hacks for logic problems rot.
- **Keep platform-specific selectors in the project** (its `FIXY`/CLAUDE.md), not in cortex — SSOT: cortex holds the *method*, the repo holds the *class names*.

## 5. Drift → reconcile (don't add patch #26)

When you spot divergence, the fix is **not** another override:

1. **Audit** — list every radius/border/selected-state literal in play (grep the injected CSS). Divergence is the finding.
2. **Extract** the role-based token block (§1) at the top of the stylesheet.
3. **Reconcile** — replace divergent literals with `var(--…)`. Same-valued literals still get tokenized (visual no-op now, one-line change forever).
4. **Verify** — render the reconciled surfaces side-by-side; see `visual-debugging.md` + `verification-loop.md` (before/after mock with **real** class names).

## Composition with cortex

- **`visual-taste.md`** — the aesthetic gate (consistency locks, anti-slop). This standard is the *mechanism* behind its "Shape/Color consistency lock" checkboxes.
- **`designer` skill** — Phase 0 harvests an existing DS into `cortex/DESIGN.md`; this standard governs the **brownfield polish / reconciliation** that follows (see designer's Phase 0 + `references/visual-debugging.md`).
- **`verification-loop.md`** — every token/surface change is verified by screenshot, not "it compiles".
- **`ssot.md`** — the token block *is* SSOT for shape; scattered literals are an SSOT violation on the visual layer.
