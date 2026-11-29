<!-- slop-check: off (this file quotes the patterns it bans) -->
# Writing without AI slop

> **Tier:** Rule 2 (quality). Applies to every text a person reads: replies, docs, README, UI copy, dashboards and maps,
> slides, e-mails, Discord messages, PR descriptions, memory files. Czech and English.
> **Why:** David, 31. 10. 2026, on the onboarding map: "strašně moc AI slop textů, je to dlouhodobý problém".
> **Machine check:** `shared/hooks/_lib/slop.cjs` (the PostToolUse hook runs it on every .md/.html/.txt/locale JSON
> Claude writes; `cortex-slop <file>` or `cortex-slop -` for anything else). Marketing copy: the `ux-copywriter`
> skill has the long blocklist in `references/cz-cultural-lint.md`.

Slop is text that looks right and says nothing. It could sit on any company's site unchanged. One phrase is not
slop; the combination is: a contrast framing, a triad, a big closing line and no number or name.

## Rules

1. **Concrete over abstract.** Name the thing, the size, the tool, the person, the date. An example instead of
   a claim, a number instead of an adjective. If a sentence could be on any consultancy's site, cut it.
2. **Say Y directly.** No contrast framing: "nejen X, ale Y", "nejde jen o X", "není to X, je to Y",
   "žádné X, jen Y", "not just X but Y", "it's not X, it's Y", "no X, no Y, just Z".
3. **Start with the content.** No openers or closers: "V dnešní době", "Stojí za zmínku", "Je důležité
   poznamenat", "Pojďme se ponořit", "Závěrem", "Sečteno a podtrženo", "In today's world", "Here's the thing",
   "In summary". No sentence starting "Určitě," "Samozřejmě," "Navíc," "Moreover," "Additionally,".
4. **No marketing or AI vocabulary.** "na jednom místě", "posunout na další úroveň", "odemknout potenciál",
   "komplexní řešení", "transformační", "průlomový", "inovativní", "bezproblémový", "uzavřený kruh", "delve",
   "leverage", "seamless", "tapestry", "vibrant", "pivotal", "empower". Use the plain word or the fact.
5. **Labels are short noun phrases.** Headings, tiles, tabs, buttons: say what is there ("Obsah školení",
   "Bannery"), not a sentence, a question or a teaser ("Co na školení bylo", "Jedna hodina. Tři úkoly.").
   No colon reveal in titles ("Onboarding klienta: celá pipeline na jednom místě" → "Onboarding nového klienta").
6. **A description earns its line.** On a tile, card or row: one fact the title does not already say (size,
   owner, tool, condition). If it only restates the title or sells it, delete it. Rules and limits stay
   ("Volá podpora"); slogans go ("žádná šablona přes kopírák").
7. **No tricks of rhythm.** No rhetorical Q&A ("Výsledek? Rychlost."), no one-word drama ("Tečka."), no
   default triads (use the real count: two, four), no run of short sentences. Vary sentence length.
8. **Punctuation.** No em dash (—). In Czech the en dash is for ranges only (2–3 dny, Po–Pá); an aside gets
   commas, parentheses or its own sentence. "!" only for a real warning. No emoji as bullets or decoration.
9. **Nothing invented.** No made-up numbers, quotes, clients, results or dates. Mark a guess as a guess.
10. **No narration.** Don't describe the text ("tato kombinace", "právě tady"), don't narrate the search
    ("I could not find"), no chat phrases in a document ("Doufám, že to pomůže", "Let me know").

## Before handing text over

1. Write it.
2. Let the check run: the hook does it for files; for a message or a reply draft, `cortex-slop -`.
3. Fix every finding. Rewrite the sentence: swapping one word for its synonym keeps the slop.
4. Read it as the reader would. Ask whether it could appear on any company's site, and whether every
   number, name and claim is real. If it fails either question, rewrite it.

The check catches patterns, not emptiness. A text with no hits can still say nothing; rules 1 and 6 are on you.

## Sources (31. 10. 2026)

- Wikipedia: Signs of AI writing, https://en.wikipedia.org/wiki/Wikipedia:Signs_of_AI_writing
- nowork-ai/anti-ai-slop-cz (MIT), https://github.com/nowork-ai/anti-ai-slop-cz
- hardikpandya/stop-slop (MIT), https://github.com/hardikpandya/stop-slop
- realrossmanngroup/no_ai_slop_writing_rules, https://github.com/realrossmanngroup/no_ai_slop_writing_rules
- Research note with what was adopted: `~/.cortex/research/ai-slop-text-2026-10-31.md`
