# /cortex-sprint — co skill reálně automatizuje

Ano. Doslova. `/cortex-sprint` zabaluje celý Sprint-sized integration flow do jednoho triggeru. Co normálně zabere 30+ tool calls v main session, dělá za tebe skill + jeden workflow dispatch. Zadáš sprint, počkáš ~20–40 min, dostaneš coherent sprint commit + signed R2 verdict.

## Mapování — 8 kroků pipeline (Sprint 2.46)

| # | Krok | Co `/cortex-sprint` udělá | Co bys jinak musel ručně |
|---|------|---------------------------|--------------------------|
| 1 | Discovery | AskUserQuestion × 3–5 (sprint name+číslo · scope · deliverables · AC · risks) | Sednout, vymyslet scope, riskovat scope creep mid-execution |
| 2 | Plan artifact | Vyrobí `cortex/sprint-N-plan.md` z template (Goal + deliverables + spec-verifier ACs + 5 workflow fází + risks + out-of-scope) | Napsat 80–200 řádků formálního plan dokumentu sám |
| 3 | Workflow dispatch | Invoke Workflow tool s validated 5-fázovým pipeline: **Research → Synthesize → Implement → Review (R2 6-agent) → Confidence** | Manuálně authornout 500+ řádkový workflow script (a vyhnout se `Date.now()` ban etc.) |
| 4 | Empirical phase | Run probes z plan AC sekce — jen když sprint obsahuje probe / spike / measurement deliverable | Pamatovat na to, že máš ověřit hypotézy mimo workflow |
| 5 | Triage | Read validated findings, apply HIGH in-commit, defer architectural na N.1 s rationale → `cortex/sprint-N-r2-summary.md` | Procházet všech ~60 raw findings, dělit po severity, psát disposition |
| 6 | R2 verdict (signed) | `buildVerdict()` → `cortex/r2-verdict.json` (HMAC-SHA256 nad findings+decision); pre-commit hook ověří signaturu + schema a odblokuje commit na `PASS` | Spoléhat na `[skip-review]` marker, který workflow subagenti obcházejí |
| 7 | Doc-regen + commit | `cortex-doc-regen --apply` → atlas / capability-tree state-blocks refresh → single commit s `R2-verdict: <hash8>` v body | Pamatovat na atlas/cap-tree updates, psát commit message s R2 kontextem |
| 8 | Status report | Phase summary + deliverables delta vs plan + tests before→after + R2 HIGH/MEDIUM counts + commit SHA | Manuálně shrnout + dohlédnout, co bylo deferováno na N.1 |

## Web research je integrovaný

Krok 3, fáze **Research** = R1 web-research current state + prior art na všechny deliverables, co sahají na externí surface (verze frameworků, API, landscape, best practices, CVEs). Běží jako paralelní subagenti, výstup → `cortex/sprint-N-research.md`, feeduje Synthesize fázi. Skill teda neimplementuje proti frozen training datům — nejdřív ověří aktuální stav, pak píše kód.

## Co skill váže dohromady (6 cortex vrstev)

- `standards/workflows.md` — when-to-use decision tree + untrusted-content fencing
- `standards/sprint-pipeline.md` — canonical pipeline kontrakt (SKILL.md je operational wrapper)
- `standards/documentation.md` — doc-regen step + managed-block kontrakt
- `prompts/cortex-goal.md` — turn-budget framing pro workflow fáze
- `prompts/95-confidence.md` — Discovery questionnaire disciplína
- `bin/cortex-doc-regen.cjs` — living-docs regenerace (Sprint 2.45)

## Kdy použít / kdy ne

**Použij:** N ≥ 5 deliverables · framework-touching (`bin/`, `standards/`, `shared/skills/`, `templates/`, registry) · jdou enumerovat AC · reviewable diff (jeden logický commit).

**Nepoužívej:** cron / unattended maintenance → Steward · single-file fix nebo one-off → odpověz přímo · multi-week exploratory research → roadmap-level, ne sprint.
