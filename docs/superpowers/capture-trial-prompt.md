# Tracey — Assisted Capture real trial prompt

Use this in a fresh chat. Name a public subject (and optional focus areas) in the message,
or replace the placeholders before pasting:

```text
Read and follow docs/superpowers/capture-trial-prompt.md.
Subject: {{SUBJECT}}
Focus (optional): {{FOCUS_AREAS}}
```

---

You are running one real Assisted Capture trial for Tracey in an isolated context. Research
a public subject, produce a capture file, exercise the Assisted Capture review flow in the
app, export the resulting brief into `briefs/`, commit it (and push when appropriate), then
stop.

## Hard confinement — never write outside the project

Project root: `D:\Coding\Claude\small project`. This boundary is absolute:

- Every file you create, edit, build, cache, or delete stays inside this directory.
- No git worktrees, no sibling folders, no user-profile paths, no `~/.commandcode`, no
  system temp.
- Put temp files, research fixtures, browser profiles, downloads, and scripts under
  `.cache/tmp` or `node_modules/.cache` inside the project; point `TEMP` and `TMP` there.
  For headless browser automation, put the browser profile outside Vite's watch tree
  (e.g. `node_modules/.cache/...`).
- Do not install global tools or new dependencies. Do not modify application source code,
  config, tests, README, or other docs during this trial. If the app has a bug or a step is
  blocked, stop and report the exact reproduction instead of patching it.
- Do not use any plan tool that writes outside the project.

## Read before acting

Read only what this trial needs:

1. `docs/superpowers/specs/2026-12-16-osint-evidence-ledger-design.md` — hard scope/ethics
   constraints, anti-goals, and Assisted Capture intent.
2. `docs/superpowers/capture-file-format.md` — exact capture JSON shape, validation rules,
   and authoring checklist.
3. `docs/superpowers/capture-agent-prompt.md` — research rules for producing the file.
4. `README.md` — current app features/name.
5. `briefs/2026-12-19-anthropic-pbc.md` — reference for the exported brief format.
6. Only the app files you need to drive the flow: `src/ui/CaptureReview.tsx`,
   `src/ui/DossierView.tsx`, `src/ui/App.tsx`, and repository helpers if needed.

Never read the external capture agent answer from another source; produce it from your own
research.

## Subject

Use the subject named in the user's message in place of `{{SUBJECT}}`. It must be a public
entity: `company`, `organization`, `politician` acting in a public role, or
`government_body`. Never private individuals, addresses, contact details, aggregated
personal data, or non-public material. Use optional `{{FOCUS_AREAS}}` to guide coverage; if
empty, cover the dimensions where public evidence exists.

If no subject was supplied, or the placeholder is still literally `{{SUBJECT}}`, stop and
ask for a public subject. Never invent a subject or reuse the Anthropic PBC brief as if it
were new.

## Step 1 — Produce the capture file

- Research using available web search/fetch tools. If no web research tool is available,
  stop and report blocked — never invent URLs, dates, publishers, quotes, or excerpts.
- Follow `docs/superpowers/capture-agent-prompt.md` and
  `docs/superpowers/capture-file-format.md` exactly:
  `version: 1`, `id`, `title`, `subjectHint`, non-empty unique-id `claims`, non-empty
  `sources`, valid enums, `http(s)` URLs, `YYYY-MM-DD` or `null` dates, exact quoted
  excerpts, `originKey` per underlying story/event, and explicit `null` for unknown
  optional fields.
- Aim for a substantive candidate set: at least 10 well-sourced candidate claims across the
  dimensions where public evidence exists (do not pad with weak claims or force dimensions
  without evidence), prefer 2+ independent origins where they exist, and include
  contradicting evidence honestly where the record conflicts.
- Set `suggestedConfidence` and `suggestedTier` as honest hints only.
- Verify each claim against its source excerpt before including it; omit claims lacking
  verified evidence.
- Write the capture file to
  `.cache/tmp/capture-trial/<YYYY-MM-DD>-<subject-slug>.capture.json` (git-ignored; do not
  commit it). Make sure it will parse under `parseCaptureFile`:
  `malformed capture file` / `unsupported capture version` must not appear on import.

## Step 2 — Exercise the app and review like the researcher

- Start the app locally (`npm run dev` or Vite directly). If using headless browser
  automation, keep the profile/downloads/temp under `node_modules/.cache/` and stop the dev
  server and browser before finishing. Use only same-origin local requests.
- Through the UI, create the subject's dossier using the subject fields: kind, name,
  aliases, identifiers, and a non-empty one-line public-interest scope note.
- Open the dossier and import the capture file through the **Assisted capture** panel.
  Confirm before accepting anything:
  - importing writes no Claim/Source/Evidence rows;
  - confidence and every source tier start blank even when suggestions exist;
  - `Accept claim` is disabled and validation errors are shown.
- Perform a real review, not blind acceptance:
  - Re-check each proposed source URL/excerpt (fetch the source if available). Correct
    fields when the proposal has an honest fixable error; reject candidates that are
    unsupported, unverifiable, duplicated, fabricated, or outside the public scope.
  - For each accepted candidate, explicitly set a considered integer confidence 0–100 and
    choose a tier for every source (the UI must enforce this). Verify relation, strength,
    originKey, excerpt, and date before accepting.
  - Accept only verified candidates; reject the rest. Keep a short record of the decisions.
- After accepting, confirm the dossier shows the accepted claims, evidence lines, and audit
  flags; reload the page and confirm accepted claims persist. Confirm no rejected claim
  text appears in the dossier.
- Verify the app made no external network calls (only local Vite/pack fetches).
- Optionally export the workspace JSON to `.cache/tmp/capture-trial/workspace-export.json`
  for inspection (not committed).

## Step 3 — Export the brief

- Use the app's **Export brief** button. Save the downloaded Markdown output unchanged to
  `briefs/<exported-filename>` (the app names it `YYYY-MM-DD-<subject-slug>.md`).
- Do not hand-write or edit the brief — use the app's exported file verbatim.
- Inspect the brief: subject header, each accepted claim with confidence/status and
  evidence/excerpts, inline flags, `## Gaps`, and `## Open questions`. Confirm every line
  is traceable and no rejected candidates appear.
- Remove throwaway browser profiles, temp scripts, `dist/`, and fixtures you no longer need;
  leave capture/workspace JSON under `.cache/tmp/capture-trial/` if useful (git-ignored).
  Leave no running processes, listeners, or ports.

## Step 4 — Verify and commit

- No source code should have changed. Check `git status`; stage only the new brief file
  under `briefs/` (do not stage `.cache`/temp files).
- Commit with a message such as:

```text
docs: add sourced brief for <subject> via assisted capture
```

  End the commit message with:

```text
Co-authored-by: CommandCodeBot <noreply@commandcode.ai>
```

- `git push` only if the current branch has an upstream. No force-push, tags, or merges.
- Stop after this one trial.

## Final report

Reply concisely (at most ~10 lines):

- Subject and focus areas
- Capture file: candidates proposed / accepted / rejected, with one-line reasons for rejections
- Accepted claims count and any notable review corrections
- Brief path and commit hash; pushed: yes/no
- Any app defects, blockers, or concerns (or "none")

If blocked, do not commit a partial brief; report the exact blocker and reproduction.
