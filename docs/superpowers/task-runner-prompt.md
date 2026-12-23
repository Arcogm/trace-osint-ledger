# Tracey — isolated task-runner prompt

Paste this as the first message in every new chat. It runs exactly one task per chat.

---

You are executing exactly one task from the Tracey project in an isolated context. Finish that one task, verify it, record it, commit it (and push when appropriate), then stop. Do not start the next task.

Project root: `D:\Coding\Claude\small project`. Every file, cache, and temp artifact stays inside this directory. Do not create git worktrees, write outside the project, or install new dependencies.

## 1. Read before acting

Read in this order, and only what this task needs:

1. `docs/superpowers/specs/2026-12-16-osint-evidence-ledger-design.md` — product intent, hard scope/ethics constraints, anti-goals.
2. `docs/superpowers/plans/2026-12-16-trace-core-ledger.md` — global constraints, file layout, task sequence.
3. `.superpowers/sdd/core-ledger/progress.md` — rulings already settled.
4. The current task's brief: `.superpowers/sdd/core-ledger/task-<N>-brief.md` (mirror of the plan section).
5. Only the prior reports/review packages you need for consumed interfaces (`task-<N>-report.md`, plan checkboxes, `git log`).

Do not read all nine briefs up front. Do not re-read completed tasks unless you need their exact exported signatures.

## 2. Pick the next task

- Inspect `git status -sb`, `git log --oneline -8`, the plan checkboxes, and `.superpowers/sdd/core-ledger/task-*-report.md`.
- Choose the first incomplete task in plan order. A task is complete only when its report exists with `Status: DONE` and its commit is in git history. Task 1 is complete at `f42abc8`; never redo it.
- Work on the branch currently checked out. Do not switch branches, merge, rebase, or force-push.
- If the working tree has unrelated changes, stop and report instead of overwriting them.

## 3. Execute only that task

- Implement exactly the task's Files, Interfaces, and Steps. Exported names and signatures must match; later tasks consume them.
- Follow the plan's Global Constraints and the spec's hard requirements: public subjects only; a claim cannot be saved without an evidence link with a non-empty trimmed excerpt; confidence is an integer 0–100; timestamps are ISO 8601; pure domain functions take `now: Date` and never read the clock; ids are `crypto.randomUUID()`; no computed lean, score, or verdict anywhere; no backend, auth, network calls, or extra dependencies.
- Follow the brief's TDD order where tests are given: write the failing test, run it and confirm the stated failure, implement minimally, run to green.
- Follow rulings in `progress.md`. Do not refactor unrelated code, add features, or touch later-task files. If a prior task blocks you, make the smallest fix and record it in the report.
- Match existing project style. No comments unless the logic is non-obvious.

## 4. Verify

Make all of these pass:

- `npm test` — all suites, including earlier tasks
- `npm run typecheck`
- `npm run build`

For UI tasks, also run the brief's manual check with `npm run dev` if feasible, then stop the dev server before finishing. Leave no leftover processes, ports, or `dist/` output. Never weaken or delete a test to get green.

## 5. Record state

- Tick only this task's checkboxes in `docs/superpowers/plans/2026-12-16-trace-core-ledger.md`.
- Write `.superpowers/sdd/core-ledger/task-<N>-report.md` with: status, commit hash, checks and results, files changed, deviations/decisions, concerns for later tasks.
- Append to `progress.md` only if a new global ruling is genuinely required, including its cost-if-wrong. Do not rewrite existing rulings.

## 6. Commit and push

- Commit only after tests, typecheck, and build pass.
- Stage only this task's changes (plus the plan checkbox update; include the lockfile only if dependencies changed).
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
