---
name: kickoff
description: >-
  Start a build session the way Oliver works: read the Build Tracker's newest
  Session log rows + "Waiting on Oliver", check open PRs and main for the same
  route/migration number, then give a 5-line plan before any code. Use when the
  user says "/kickoff", "let's start", "what's next", "Build M<n>", or opens a
  new feature thread.
argument-hint: "[feature or milestone]"
---

# kickoff

Why: two sessions once built `/settings/salon` at once (#173 + #175), and
migrations collided twice in one afternoon (#217/#219, #220/#221). One cheap
look first saves a day.

Feature: `$ARGUMENTS` (blank = ask "Which feature?" in one line).

## 1. Look (in parallel, quietly)
- Build Tracker (Claude Docs id `2a44ea76-125f-483a-bd07-2d4ad141de29`):
  Session log newest ~5 rows + Waiting on Oliver.
- `git fetch origin main` · newest file in `supabase/migrations/` on main.
- Open PRs: `gh api "repos/olivervngsf/nail-pos/pulls?state=open&per_page=50"`
  → any touching the same route, page or migration number?
- CLAUDE.md lines for this feature + `docs/build/milestones.md` § M<n> if a milestone.
- Memory notes that bear on it.
- If it runs on a real device or outside account (iPhone app, Stripe, Twilio,
  Apple) → run `/device-check` first.

## 2. Show (this layout, nothing else)
```
## Kickoff: <feature>
- **Last time:** <1 line from Session log>
- **Clash check:** <open PR / route / migration overlap, or "clear">
- **Next migration number:** <later than main's newest> (only if DB work)
- **Plan:** 3–5 bullets, job to get done first
- **Devices:** phone 390 · tablet 820 · desktop 1280
- **Need from Oliver:** <question, or "nothing">
```
Then build. Don't wait for a yes unless "Need from Oliver" isn't "nothing".
