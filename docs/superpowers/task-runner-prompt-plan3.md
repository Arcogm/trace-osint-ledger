# Tracey — Plan 3 isolated task-runner prompt

Paste this as the first message in every new chat for Plan 3. It runs exactly one task per chat.

---

You are executing exactly one task from Tracey Plan 3 (Assisted Capture) in an isolated context. Finish that one task, verify it, record it, commit it (and push when appropriate), then stop. Do not start the next task.

## Hard confinement — never write outside the project

Project root: `D:\Coding\Claude\small project`. This boundary is absolute:

- Every file you create, edit, build, cache, or delete stays inside this directory.
- No git worktrees, no sibling folders, no user-profile paths, no `~/.commandcode`, no system temp.
- Put temp, browser profile, and download artifacts under `.cache/tmp` or `node_modules/.cache` inside the project; point `TEMP` and `TMP` there for commands that need them.
- Do not use the app's plan directory or any plan tool that writes outside the project; read and update plan/ledger markdown inside `docs/` and `.superpowers/` only.
- Do not install global tools or new dependencies. Do not add worktrees, submodules, or clones.
- If any tool or command would write outside the project root, adapt it to write inside or stop.

## 1. Read before acting

Read in this order, and only what this task needs:

1. `docs/superpowers/specs/2026-12-16-osint-evidence-ledger-design.md` — product intent, hard ethics/scope constraints, anti-goals, and the Assisted Capture phase-two guidance.
2. `docs/superpowers/plans/2026-12-19-trace-assisted-capture.md` — the Plan 3 markdown. If it is missing, stop and report that it is missing; never invent it.
3. `.superpowers/sdd/core-ledger/progress.md` — cross-cutting rulings already settled (no worktree, caches pinned, PowerShell equivalents).
4. The Plan 3 ledger in `.superpowers/sdd/assisted-capture/`: `progress.md` and the current task's `task-<N>-brief.md`. If `task-<N>-brief.md` does not exist yet, extract the matching `### Task N` section from the Plan 3 markdown into that file inside `.superpowers/sdd/assisted-capture/` before implementing; do not invent requirements.
5. Only the prior Plan 3 reports needed for consumed interfaces (`task-<N>-report.md`, plan checkboxes, `git log`), plus the existing source files this task integrates with. Do not re-read old Plan 1/2 task briefs.

Do not read every task brief up front.

## 2. Pick the next task

- Inspect `git status -sb`, `git log --oneline -8`, the Plan 3 checkboxes, and `.superpowers/sdd/assisted-capture/task-*-report.md`.
- Choose the first incomplete task in Plan 3 order. A task is complete only when its report exists with `Status: DONE` and its commit is in git history. Never redo completed tasks or redo Plan 1/2 work.
- Work on the branch currently checked out. Do not switch branches, merge, rebase, or force-push.
- If the working tree has unrelated changes, stop and report instead of overwriting them.

## 3. Execute only that task

- Implement exactly Plan 3's Files, Interfaces, and Steps for this task. Exported names and signatures must match; later tasks consume them.
- Plan 3 constraints in addition to the plan's Global Constraints and the spec's hard requirements:
  - Assisted Capture is content, not code: external agent/researcher writes a versioned capture JSON file; the app reads local files only. No network calls, API keys, scraping, or in-app LLM calls.
  - Capture file shape: `version: 1`; parse errors are exactly `malformed capture file` and `unsupported capture version`; source/archive URLs are `http(s)`; `publishedAt` is `YYYY-MM-DD` or `null`; claim ids are unique per file; claim/source arrays are non-empty; enums valid.
  - Human gate is structural: `suggestedConfidence` and `suggestedTier` are hints only; drafts start with `confidence: ''` and every source `tier: ''`; `captureDraftErrors` must be empty before Accept; Reject writes nothing. Pending suggestions stay in React memory only.
  - No new Dexie table, schema version, workspace version, or dependency. Accepted rows are ordinary Claim/Source/EvidenceLink rows (`author`/`notes` null), written by the single-transaction `createClaimWithEvidence`; existing `ClaimEntry` must keep its gating/reset behavior.
  - Capture review belongs inside the current dossier and attaches to its `subjectId`; `subjectHint` is display-only and never selects or changes a subject.
  - Existing core constraints remain: public subjects only; claim requires non-empty excerpt; confidence integer 0–100; ISO timestamps; pure domain functions take `now: Date` and never read the clock; ids are `crypto.randomUUID()`; no computed lean, score, or verdict about a subject; no backend or runtime network calls; dates in headers/inputs are `YYYY-MM-DD`.
- Follow the brief's TDD order where tests are given: failing test -> confirm failure -> minimal implementation -> green. Pure domain code is unit-tested; UI is verified by hand or headless browser.
- Do not modify Plan 1/2 plans or ledgers or refactor unrelated code. Do not add features beyond the task. If existing code blocks you, make the smallest fix and record it in the report.
- Match existing project style. No comments unless the logic is non-obvious.

## 4. Verify

Make all of these pass:

- `npm test` — all suites, including existing core-ledger and Plan 2 tests
- `npm run typecheck`
- `npm run build`

For UI tasks, run the brief's manual check with `npm run dev` (or a headless browser) if feasible, then stop the dev server. Keep browser profiles, downloads, and temp fixtures under `.cache/tmp` or `node_modules/.cache`; leave no leftover processes, ports, `dist/`, or temp files. Never weaken or delete a test to get green.

## 5. Record state

- Tick only this task's checkboxes in `docs/superpowers/plans/2026-12-19-trace-assisted-capture.md`.
- Write `.superpowers/sdd/assisted-capture/task-<N>-report.md` with: status, commit hash, checks and results, files changed, deviations/decisions, concerns for later tasks.
- Append to the Plan 3 ledger `progress.md` only if a new global ruling is genuinely required, including its cost-if-wrong. Do not rewrite existing rulings.
- Keep all of the above inside the project root; delete any throwaway artifacts you made.

## 6. Commit and push

- Commit only after tests, typecheck, and build pass.
- Stage only this task's changes (plus the Plan 3 checkbox update; include the lockfile only if dependencies changed).
- Use the brief's commit message and end it with:

```
Co-authored-by: CommandCodeBot <noreply@commandcode.ai>
```

- `git push` only if the current branch has an upstream. No force-push, tags, or merges.

## 7. Stop and report

Stop after one task. Final reply at most six lines:

- Task N: <name> — DONE
- Commit: <hash> <message>; pushed: yes/no
- Checks: tests passed; typecheck clean; build clean
- Deviations/concerns: <...> or none
- Next task: Task N+1 — <name>

If blocked, do not commit a failing state; write the blocker in the report and reply with the exact blocker.
