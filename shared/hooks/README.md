# shared/hooks/

Universal Claude Code hooks shipped to `~/.claude/shared/hooks/` by the installer. They activate once registered in `~/.claude/settings.json`; `cortex-hooks-register` writes them there.

## Hook roster

| File | Hook event | Purpose |
|---|---|---|
| [`session-start.cjs`](./session-start.cjs) | `SessionStart` | Inject project context: PROGRESS.md sprint state, CLAUDE.md and MEMORY.md presence, git branch and recent commits, doctor hints. Reads `cortex/projects/<slug>.md` if present. |
| [`auto-orchestrate.cjs`](./auto-orchestrate.cjs) | `UserPromptSubmit` | When a prompt looks like a new implementation request, add guidance on parallel agents, research cache state and running budget as context. Never spawns agents, never blocks. Also re-injects `.claude/compact-state.md` on the first prompt after a compaction. |
| [`block-destructive.cjs`](./block-destructive.cjs) | `PreToolUse` (Bash) | Deny `rm -rf /`, `git push --force` to main, `DROP TABLE`, `supabase db reset`, `--no-verify` and similar destructive patterns unless an explicit operator override env var is set. |
| [`pre-commit-review-gate.cjs`](./pre-commit-review-gate.cjs) | `PreToolUse` (Bash) | Deny a `git commit` of a non-trivial diff when no review agent ran this session and no signed R2 verdict exists. The reason tells the agent to run the review first. |
| [`pre-tool-use.cjs`](./pre-tool-use.cjs) | `PreToolUse` | Record the start time of each tool call so post-tool-use can log its duration. |
| [`post-tool-use.cjs`](./post-tool-use.cjs) | `PostToolUse` | Append one redacted JSONL entry per tool call to `~/.cortex/journal/YYYY-MM-DD-<slug>.jsonl` (metadata only: never file contents, user input, API responses or secrets). Drop the review marker the commit gate reads when a review agent finishes. Run the AI-slop check on prose Claude just wrote (`_lib/slop.cjs`). Keep the knowledge archive (`_lib/archiv.cjs`): a write to `~/.cortex/research/` rebuilds `research/INDEX.md`, a write to a project `memory/` folder mirrors it to `~/.cortex/pamet/<projekt>/` (never deletes), both committed to the local git repo `~/.cortex`; a shell command touching either runs a full catch-up. |
| [`pre-compact.cjs`](./pre-compact.cjs) | `PreCompact` | Save recovery state to `.claude/compact-state.md` before Claude Code compresses history: `<cwd>/PROGRESS.md` plus every `PROGRESS*.md` / `PLAN-*.md` the session wrote or edited (from the transcript tail), and frozen trackers by name (`_lib/trackers.cjs`; `session-start.cjs` flags a frozen `PROGRESS.md` too). |
| [`post-compact.cjs`](./post-compact.cjs) | `PostCompact` | Leave `.claude/compact-recovery-pending.json` so auto-orchestrate re-injects the saved state on the next prompt (PostCompact itself cannot inject context). |
| [`subagent-start.cjs`](./subagent-start.cjs) | `SubagentStart` | Inject a compact cortex discipline preamble into each subagent, plus a per-type addendum pointing at the standard that agent enforces. |
| [`task-completed.cjs`](./task-completed.cjs) | `TaskCompleted` | Nudge once when an implementation task is closed without naming the verification that proved it works. |
| [`tirith-scan.cjs`](./tirith-scan.cjs) | not registered by default | Optional wrapper around the MIT Rust binary `cortex-tirith` that scans Read inputs for context-file injection attacks. Fails open if `cortex-tirith` isn't installed. |

## Fail-open contract

Every hook is **failure-isolated**: errors are caught and swallowed, and the hook exits 0. A broken hook MUST NOT crash a Claude Code session. Errors are written to `~/.cortex/.hook-errors.log` (redacted, rotated at 16 KB). The gates (`block-destructive`, `pre-commit-review-gate`) deny through `permissionDecision: 'deny'` in their output, not through the exit code. They are registered with `onFailure: "block"` (Claude Code 2.1.295+): if a gate can't start, times out or exits with a code other than 0 or 2, Claude Code blocks the Bash call instead of running it unchecked. Every other hook keeps the default and lets the action through.

If a gate cannot run at all (`node` missing from PATH, `~/.claude/shared/hooks/` deleted, a cold start slower than the timeout), every Bash call is blocked, including `cortex-hooks-register --remove`. The Edit tool still works: delete the two `"onFailure": "block"` keys or raise `timeout` in `~/.claude/settings.json`, or fix it in an editor. `CORTEX_HOOKS_DISABLED=1` does not help here, because it is read by the hook that failed to start.

## Registration

`bin/cortex-hooks-register.cjs` holds the canonical entries (`HOOK_SPEC`: events, matchers, timeouts) and merges them into `~/.claude/settings.json`; `INSTALL_NOTES.md` documents the same block and a test keeps the two aligned. Add a new hook in both places, then update the roster above.

## Disabling

Set `CORTEX_HOOKS_DISABLED=1` to no-op every hook (still exits 0). Useful for debugging without uninstalling.

## Contract tests

Hook contracts are verified in [`tests/contract/`](../../tests/contract/): each hook has an input-shape fixture and an output-shape assertion. Tier-4 hard gate.
