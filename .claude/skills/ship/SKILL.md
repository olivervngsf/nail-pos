---
name: ship
description: >-
  Finish a build end to end: build + lint + types + unit + the related e2e,
  show the result on 3 devices, commit, push, open a draft PR, watch it, update
  CLAUDE.md and the Build Tracker. Use when the user says "/ship", "done",
  "wrap it up", "push it", "make the PR".
---

# ship

## 1. Prove it works
- `npm run build` (lint + types) · `npm test` · related e2e
  (`npx playwright test e2e/<x>.spec.ts --trace off`) + `e2e/phone.spec.ts` if
  a desk screen changed. SQL test on test project if DB changed.
- Failing → fix. Never skip or quiet a test.

## 2. Show it
- Run `/show` for every changed screen (phone · tablet · desktop + clip).

## 3. Record it
- CLAUDE.md: one dense line for the feature (what, where, files, migration
  "applied to test", tests, what's NOT built). Update, don't duplicate.
- New words in EN + VI. New plain-words page → link from the Hub.
- If a go-live step changed → `docs/go-live-plan.md` + Admin → System checks.

## 4. Push it
- Commit on the session branch (never main). Migration? Re-check main's newest
  number first.
- `git push -u origin <branch>` → draft PR (template headings), body = plain
  bullets + screenshots list. `subscribe_pr_activity` and tell Oliver it's watched.

## 5. Log it
- Build Tracker (Claude Docs id `2a44ea76-125f-483a-bd07-2d4ad141de29`):
  Session log row (date · topic · decided · built · PR), tick/add Waiting on
  Oliver, move the feature status.

## 6. Reply (compact)
```
- **Built:** <plain words>
- **Checked:** phone · tablet · desktop · tests <green>
- **PR:** <link> (draft, watching)
- **Your turn:** <clicks only Oliver can do, or "nothing">
```
