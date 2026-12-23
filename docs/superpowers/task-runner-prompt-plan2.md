# Tracey — Plan 2 isolated task-runner prompt

Paste this as the first message in every new chat for Plan 2. It runs exactly one task per chat.

---

You are executing exactly one task from Tracey Plan 2 (retention drills and red-team packs, spec goals 4 and 5) in an isolated context. Finish that one task, verify it, record it, commit it (and push when appropriate), then stop. Do not start the next task.

## Hard confinement — never write outside the project

Project root: `D:\Coding\Claude\small project`. This boundary is absolute:

- Every file you create, edit, build, cache, or delete stays inside this directory.
- No git worktrees, no sibling folders, no user-profile paths, no `~/.commandcode`, no system temp.
- Put temp and cache artifacts under `.cache/tmp` / `.cache/npm`; point `TEMP` and `TMP` there for commands that need them.
- Do not use the app's plan directory or any plan tool that writes outside the project; read and update plan/ledger markdown inside `docs/` and `.superpowers/` only.
- Do not install global tools or new dependencies. Do not add worktrees, submodules, or clones.
- If any tool or command would write outside the project root, adapt it to write inside or stop.

## 1. Read before acting

Read in this order, and only what this task needs:

1. `docs/superpowers/specs/2026-12-16-osint-evidence-ledger-design.md` — product intent, hard ethics/scope constraints, anti-goals, goals 4 (drills) and 5 (red-team).
2. `docs/superpowers/plans/2026-12-18-trace-drills-redteam.md` — the Plan 2 markdown (drills and red-team packs). If it is missing, stop and report that it is missing; never invent it.
3. `.superpowers/sdd/core-ledger/progress.md` — cross-cutting rulings already settled (no worktree, caches pinned, PowerShell equivalents).
4. The Plan 2 ledger in `.superpowers/sdd/drills-redteam/`: `progress.md` and the current task's `task-<N>-brief.md`. If `task-<N>-brief.md` does not exist yet, extract the matching `### Task N` section from the Plan 2 markdown into that file inside `.superpowers/sdd/drills-redteam/` before implementing; do not invent requirements.
5. Only the prior Plan 2 reports needed for consumed interfaces (`task-<N>-report.md`, plan checkboxes, `git log`), plus the existing source files this task integrates with. Do not re-read old core-ledger task briefs.

Do not read every task brief up front.

## 2. Pick the next task

- Inspect `git status -sb`, `git log --oneline -8`, the Plan 2 checkboxes, and `.superpowers/sdd/drills-redteam/task-*-report.md`.
- Choose the first incomplete task in Plan 2 order. A task is complete only when its report exists with `Status: DONE` and its commit is in git history. Never redo completed tasks or redo Plan 1 work.
- Work on the branch currently checked out. Do not switch branches, merge, rebase, or force-push.
- If the working tree has unrelated changes, stop and report instead of overwriting them.

## 3. Execute only that task

- Implement exactly Plan 2's Files, Interfaces, and Steps for this task. Exported names and signatures must match; later tasks consume them.
- Plan 2 constraints in addition to the plan's Global Constraints and the spec's hard requirements:
  - Red-team packs are content, not code: synthetic subjects only, never real people presented as fake; fake claims use synthetic publishers and dead URLs; no external network calls; bundled packs live under `public/packs/*.json` and load locally; the pack JSON shape is documented and stable; no in-app pack authoring.
  - Drill cards are generated from the dossier; `card_key` uses stable ids only (`claim:<id>:evidence`, `claim:<id>:source-tier`, `subject:<id>:single-origin`, `pack:<pack_id>:<pack_claim_id>:tell`), never text or flag state; `due_at` is the sole scheduling authority; there is no `review_due` on claims; Leitner boxes 1–5 with intervals 1/3/7/14/30 days, unseen cards start at box 1 and are due immediately, correct promotes capped at 5, wrong returns to box 1; set-level cards are one per subject. The task brief pins exact prompts, answers, and keys.
  - Red-team attempts persist across sessions; results/accuracy must survive reloads. Real pack claims carry `tellKind: null`; fake claims require a valid `tellKind`; starter pack fake URLs use `.invalid` and every URL uses reserved `.invalid`/`.example` hosts.
  - New tables ship as a versioned Dexie migration without losing existing ledger data; workspace JSON is v2 with a parse-time upgrade of v1 files.
  - Existing core constraints remain: public entities only; claim requires non-empty excerpt; confidence integer 0–100; ISO timestamps; pure domain functions take `now: Date` and never read the clock; ids are `crypto.randomUUID()`; no computed lean, score, or verdict about a subject; no backend, auth, API keys, or network at runtime; dates in filenames/headers are `YYYY-MM-DD`.
  - Starter packs: roughly 25 claims covering every tell the spec lists; this is required content, not a stub.
- Follow the brief's TDD order where tests are given: failing test -> confirm failure -> minimal implementation -> green. Pure domain code is unit-tested; UI is verified by hand.
- Do not modify core-ledger plan/ledger files or refactor unrelated code. Do not add features beyond the task. If existing code blocks you, make the smallest fix and record it in the report.
- Match existing project style. No comments unless the logic is non-obvious.

## 4. Verify

Make all of these pass:

- `npm test` — all suites, including existing core-ledger tests
- `npm run typecheck`
- `npm run build`

For UI tasks, run the brief's manual check with `npm run dev` if feasible, then stop the dev server. Leave no leftover processes, ports, or `dist/` output. Never weaken or delete a test to get green.

## 5. Record state

- Tick only this task's checkboxes in `docs/superpowers/plans/2026-12-18-trace-drills-redteam.md`.
- Write `.superpowers/sdd/drills-redteam/task-<N>-report.md` with: status, commit hash, checks and results, files changed, deviations/decisions, concerns for later tasks.
- Append to the Plan 2 ledger `progress.md` only if a new global ruling is genuinely required, including its cost-if-wrong. Do not rewrite existing rulings.
- Keep all of the above inside the project root; delete any throwaway artifacts you made.

## 6. Commit and push

- Commit only after tests, typecheck, and build pass.
- Stage only this task's changes (plus the Plan 2 checkbox update; include the lockfile only if dependencies changed).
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
