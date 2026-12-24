# Tracey — documentation tidy-up prompt

Use this in a fresh chat. Branch cleanup is opt-in and defaults to off:

```text
Read and follow docs/superpowers/tidy-up-prompt.md.
Clean branches: no
```

Use `Clean branches: yes` only if you explicitly want the verified merged branches
`feat/core-ledger` and `update-task-runner-prompt-plan2-md-and-t` deleted locally and
remotely.

---

You are running one documentation tidy-up task for Tracey in an isolated context. Finish
it, verify it, commit it (and push when appropriate), then stop.

## Hard confinement — never write outside the project

Project root: `D:\Coding\Claude\small project`. This boundary is absolute:

- Every file you create, edit, build, cache, or delete stays inside this directory.
- No git worktrees, no sibling folders, no user-profile paths, no `~/.commandcode`, no
  system temp.
- Put any temp artifacts under `.cache/tmp` inside the project.
- Do not install global tools or new dependencies.
- Do not modify application source code, configs, tests, `briefs/`, `.superpowers/`
  ledgers, or generated pack content in this task. If a doc reference turns out to be code
  or a real bug, stop and report instead of changing code.

## Context

The product was renamed from its placeholder name "Trace" to **Tracey** in commit
`061d5a4` (README, package name, index title, App header). Most documentation was written
before that rename and still uses "Trace" as the product name. Align the product-name
wording in tracked documentation to "Tracey" without breaking paths, links, code, or
historical artifacts.

## Step 1 — Audit and update product-name prose

- Confirm the current checkout is `main` and the working tree has no unrelated changes. If
  not, stop and report instead of switching, merging, rebasing, or overwriting work.
- Scan tracked files, for example with `git grep -n -w Trace` (and a case/word scan for
  `Trace` in markdown), and read every hit before editing.
- Update product-name prose and headings to `Tracey` in tracked documentation, including
  where applicable:
  - `docs/superpowers/specs/2026-12-16-osint-evidence-ledger-design.md` — title and
    product-name prose; update the "Naming and copy" placeholder note to say the working
    title "Trace" was a placeholder and the product is now named Tracey.
  - `docs/superpowers/plans/2026-12-16-trace-core-ledger.md` — plan title and
    product-name prose.
  - `docs/superpowers/plans/2026-12-18-trace-drills-redteam.md` — plan title and goal
    prose ("Trace ledger").
  - `docs/superpowers/plans/2026-12-19-trace-assisted-capture.md` — plan title and
    product-name prose.
  - `docs/superpowers/task-runner-prompt.md`, `task-runner-prompt-plan2.md`,
    `task-runner-prompt-plan3.md` — titles and "Trace project"/"Trace Plan" prose.
  - `docs/superpowers/capture-file-format.md` and `capture-agent-prompt.md` — titles and
    "Trace reads"/"called Trace"/"Trace capture file format" prose.
  - Any remaining tracked markdown/README hits (re-scan to confirm).
- **Preserve everything that is not product-name prose**:
  - Do not rename files, directories, links, anchors, or plan filenames (paths like
    `.../2026-12-16-trace-core-ledger.md` and `docs/superpowers/task-runner-prompt-plan2.md`
    stay exactly as they are).
  - Do not change code or code literals: `TraceDB`, `super('trace')`,
    `new Dexie('trace-migration-test')`, `trace-workspace-YYYY-MM-DD.json`, the Dexie
    database name `'trace'`, schema/test identifiers, command examples, placeholder HTML
    such as `<h1>Trace</h1>`, or any string inside fenced code blocks or inline code.
  - Do not change the GitHub remote/repository URL or branch names.
  - Do not edit gitignored `.superpowers/` ledgers/reports, existing `briefs/*.md`
    generated briefs, package-lock/dist, or historical commit messages.
  - Avoid touching unrelated prose just for style; keep diffs minimal and reviewable.
- After editing, re-run the scan (`git grep -n -w Trace` and equivalents). List any
  remaining occurrences and confirm each is an allowed exception (file path/link, internal
  identifier, code literal, historical artifact, or repo URL).

## Step 2 — Verify

- Run `npm test`, `npm run typecheck`, and `npm run build`; remove `dist/` afterward. No
  source code should have changed — the app must still build and pass all tests.
- Check that every relative markdown link in the edited docs resolves to an existing file
  (unchanged paths, no broken links).
- Review `git diff` to confirm only product-name prose changed and no code/path unintended
  edits slipped in.

## Step 3 — Commit and push

- Stage only the edited documentation files.
- Commit with a message such as:

```text
docs: align product name to Tracey
```

  End the commit message with:

```text
Co-authored-by: CommandCodeBot <noreply@commandcode.ai>
```

- Push with `git push` only if the current branch (`main`) has an upstream. No force-push,
  tags, or merges.

## Step 4 — Optional merged-branch cleanup

Do this step **only** if the user's invocation explicitly includes `Clean branches: yes`.
Otherwise skip deletion and report that cleanup was not requested.

If enabled:

- Confirm you are on `main` with a clean working tree and that the two candidate branches
  exist (`feat/core-ledger`, `update-task-runner-prompt-plan2-md-and-t`) locally and/or on
  `origin`.
- Verify each candidate is fully merged into `main` using `git branch --merged main` and,
  for remote branches, `git branch -r --merged origin/main` / commit ancestry checks. Never
  delete an unmerged branch.
- Delete only those two verified merged branches:
  - Local: `git branch -d <name>` (safe delete; never `-D`). If `-d` refuses, stop on that
    branch and report.
  - Remote (only if present and verified merged): `git push origin --delete <name>`.
- Do not delete `main`, `origin/main`, or any other branch; no force-push, tags, or merges.
- Report exactly what was deleted or skipped and why.

## Final report

Reply concisely (at most ~10 lines):

- Files updated with product-name changes
- Remaining `Trace` occurrences that were intentionally preserved (category/paths)
- Checks: tests passed; typecheck clean; build clean
- Commit hash and pushed: yes/no
- Branch cleanup: skipped (not requested) / deleted / not attempted due to verification failure

If blocked, do not commit an incomplete/suspect change; report the blocker and stop.
