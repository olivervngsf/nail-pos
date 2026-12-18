---
name: migration
description: >-
  Add a database change the safe way: pick a number later than main + every
  open PR, write the file, apply to the TEST project only, add a SQL test, run
  advisors and check-migrations. Never touch live by hand. Use whenever a task
  needs a new table, column, RPC, trigger or policy, or the user says
  "/migration".
argument-hint: "<short_name>"
---

# migration

Rules (from CLAUDE.md, learned the hard way):
- Name `supabase/migrations/<YYYYMMDDNNNNNN>_<short_name>.sql`; number LATER than
  every file on main AND every open PR's migration. Never reuse a number or a name.
- Never edit an applied migration. Never `apply_migration` on live
  (`ezztedoibviyaapcdvhy`); live gets it from main via "Live database" workflow.
- Every salon table: `salon_id` + RLS via `is_member()` / `is_admin()`.
- New top-level route word → add to `_slug_reserved()` (add to the list, don't rewrite).
- New protected action → `ok.<purpose>` key in `src/lib/roles.ts` + migration.
- Client phone/email: full only for owner, hidden server-side for everyone else.
- New audit action → `activity.a.<action>` words EN + VI.

## Steps
1. `git fetch origin main`; list main's newest file + open PRs' migration files
   (`gh api repos/olivervngsf/nail-pos/pulls/<n>/files`). Pick the next number.
2. Write the migration. Functions: `security definer` + `set search_path = ''`.
3. Apply to TEST (`eoamccaeovuahveytbnr`) with Supabase `apply_migration`.
4. SQL test `supabase/tests/<short_name>.sql` (rollback at end; make test users
   platform admins when creating salons). Run it on test with `execute_sql`.
5. `bash scripts/check-migrations.sh` + Supabase `get_advisors` (security) → 0 new errors.
6. Note in CLAUDE.md line: "migration `<file>` (applied to test), SQL test `<file>`".
7. Right before merge: re-check main's newest number; renumber if someone
   merged first.
8. Real salons: a migration that backfills or changes existing rows must say which salons it touches. Anything that writes to a REAL salon's data (not Lotus Demo Nails, `DEMO_SALON_ID`) = alert Oliver first. Never delete or wipe the demo salon.
