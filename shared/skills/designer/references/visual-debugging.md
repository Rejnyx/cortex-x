# Visual debugging — render-bug root-cause playbook

> A visual bug that "won't go away after three tries" is almost always a
> **wrong diagnosis**, not a stubborn CSS value. Each entry below is a *class*
> of render bug: **symptom → root cause → fix → verify**. Reach here when a
> layout/paint glitch survives obvious patches — especially when styling a
> platform you don't own (injected CSS). Pairs with
> [`standards/design-systems.md`](../../../standards/design-systems.md) §4-5.

**Golden rule:** reproduce the bug before fixing it. If you can't make it appear
in a Playwright mock with the *real* class names, you don't understand it yet —
and you'll "fix" it three more times. See `standards/verification-loop.md`.

---

## 1. Opaque fill over a gradient / tinted background → hard-edged rectangle

- **Symptom:** a lighter/darker rectangle with sharp edges where a bar/backdrop sits over a glow, gradient, or a section of a different shade. Reads as "broken / cut".
- **Root cause:** an **opaque** backing (`background: var(--page-bg)`) can only ever match *one* flat color. Over anything non-uniform (glow tail, low-gray section, image) it **repaints** instead of blending → visible seam. Guessing the "right" color is a losing game because the surrounding color varies (theme, scroll position, glow).
- **Fix:** make the backing **translucent + frosted** so it *tints what's behind it* instead of replacing it, and **mask-fade the edges** so there's no hard line:
  ```css
  background: color-mix(in srgb, var(--surface) 80%, transparent);
  backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
  mask-image: linear-gradient(to bottom, transparent 0, #000 .85rem, #000 calc(100% - .5rem), transparent 100%);
  ```
  Translucency is **robust to any background** (light/dark/gradient) — opaque never is.
- **Verify:** reproduce with a *mismatched* surrounding color (force the worst case) — before = hard rectangle, after = blends.

## 2. `overflow-x: auto` clips `box-shadow` / content vertically

- **Symptom:** shadows on chips/cards in a horizontal scroller are sliced flat at top/bottom.
- **Root cause:** CSS spec — when one axis is not `visible`, the other computes to `auto` (not `visible`). So `overflow-x:auto` silently forces `overflow-y:auto` → the row clips its own overflow (shadow, ring).
- **Fix:** put the shadow/backing on the **wrapper** (the non-scrolling parent), not the scroll row; or drop the shadow for a flat border. Padding-to-fit is unreliable.
- **Verify:** screenshot the scroller at rest; shadow intact top+bottom.

## 3. Scroll-lock (radix / `react-remove-scroll`) breaks `position: sticky`

- **Symptom:** opening a dropdown/select/modal makes the sticky navbar or summary **jump / disappear**, worst when scrolled to the bottom.
- **Root cause:** the lib sets `body { overflow: hidden }` (+ padding compensation) while open. `overflow:hidden` on the scroll container **re-bases sticky offsets** → sticky elements reposition.
- **Fix:** this is a **platform-ask** (the lib's JS owns it) — log it. Best-effort CSS mitigation only: `html { scrollbar-gutter: stable }` reduces the layout shift; it does **not** fully fix the sticky re-base. Be honest that CSS can't close it.
- **Verify:** open the control while scrolled to the bottom (the trigger condition), not just at the top.

## 4. `backdrop-filter` looks boxy / won't clip to a shape

- **Symptom:** a frosted panel's blur spills past its rounded corners or fades abruptly.
- **Root cause:** `backdrop-filter` fills the element's border-box; rounded/soft edges need an explicit mask.
- **Fix:** add `mask-image` (radial or linear) to fade/clip the blur cleanly (the "masked-blur" technique). Same tool solves edge-fades (§1) and rounded frosted cards.
- **Two more glass tells (a "cheap"/"unfinished" frosted navbar or panel):**
  - **Tint opacity too low** → busy content (a colored CTA, images) scrolling *under* the panel bleeds through as readable **streaks**. A frosted bar needs enough opacity that content becomes a smooth wash, not legible shapes — bump the fill from ~80% toward ~88–92% and add `saturate(1.3–1.5)` for a richer frost. Add a hairline border + soft shadow so the floating panel reads intentional, not "see-through".
  - **Missing `-webkit-backdrop-filter`** → Safari/iOS renders **no blur at all**; the panel is just a translucent rectangle with everything showing through = looks broken on half of mobile. Always ship the `-webkit-` twin alongside `backdrop-filter`.

## 5. Fixed/absolute overlay renders *under* a sticky bar

- **Symptom:** a cookie bar / toast / FAB sits behind the category filter or navbar.
- **Root cause:** z-index math — the overlay's `z-index` (often a hardcoded low value like `1`) loses to a sticky element's higher index. Not a stacking-context quirk if both share the root context.
- **Fix:** raise the overlay's `z-index` above the highest sticky layer (audit the actual values: filter, navbar). If the overlay is platform-owned, override its `[data-testid]` z-index.
- **Verify:** trigger the overlay on the page/scroll position where the sticky element is present.

## 6. Display/brand font bleeds onto all UI

- **Symptom:** buttons, inputs, prices inherit a decorative display font → cramped, illegible, "off".
- **Root cause:** setting the display font as the **primary family** makes every element inherit it. UI controls should stay on a clean sans.
- **Fix:** pin the sans on controls explicitly (`.button, button, input, select, [data-testid*='price']{ font-family: <sans> !important }`) and reserve the display font for names/headings. Platform cascade often forces the display font → `!important` needed.
- **Verify:** screenshot a button + price + input; confirm sans, not display.

## 7. Notched-outline (Material) form fields read "oldschool"

- **Symptom:** inputs feel dated — a bordered box with the label sitting in a *gap* in the top border, going a hard accent-colored frame on focus.
- **Root cause:** the notched-outline text field (fieldset + legend cutout) was the 2018 Material look; in 2026 it reads heavy and old. The notch + full frame are the tells.
- **Fix — two valid directions, and filled is NOT always the safe one:**
  - **Strong clean outlined** (usually the better call): keep a real border but make it *crisp* — `1.5px` in a mid-tone token (not a thin light-gray that vanishes), going `2px` accent on focus, control-radius. A well-executed outlined field with a floating label is *current* (Material 3 / Flowbite / Stripe all ship it) — "oldschool" was the weak thin border, not the pattern. Give the floating label a **background matching the card** so it cleanly notches the border (no strike-through); on an outlined/transparent input that label bg is invisible in the placeholder-inside state too.
  - **Filled** (fill + no border + bottom-accent focus): looks modern *but* has two traps — (a) it can **blend into the card** (low contrast → "is this even a field?"); (b) a white label bg over a low-gray fill shows an ugly patch in the placeholder-inside state, so you're forced onto a bottom-accent focus, and a *full* inset ring would **strike through** the floating label.
- **Autocomplete / combobox is the real trap — the dropdown is usually PORTALED.** The suggestions panel (`radix Popover.Content` etc.) renders to `document.body`, NOT inside your form/field container — so a container-scoped override styles the input but **can't reach the dropdown**, leaving a mismatched panel hanging below (disconnected border = "broken"). Style the portaled panel with a **global** selector, and coordinate the open state: input squares its bottom corners + accent border with `border-bottom-color: transparent`, panel gets `border-top: none` + matching accent + bottom radius, so input+panel read as one unit. Prefer **outlined** here — killing the input's border (filled) desyncs it from the panel's border system.
- **Scope gotcha:** the same field component also appears in sibling containers (an address autocomplete lives in a delivery box that may be *outside* the main form wrapper). Scope to **every** container it appears in — or, for the portaled dropdown, go global.
- **Verify:** screenshot **all** states — rest, hover, focus, **open-with-dropdown**, error — on the real class names before deploying. The open+dropdown state is where CSS-only field restyles break.

---

## Meta: why these repeat

Every entry is a case where the **obvious** fix (tweak the color, add padding, bump a z-index locally) treats the symptom. The durable fix names the *mechanism* (spec-forced overflow, translucent-vs-opaque, JS scroll-lock, inheritance). When a UI bug resists 2 patches, stop patching and identify which mechanism you're fighting — then reproduce it to confirm before the third try.
