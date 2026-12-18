# Agents (sub-agents for Claude Code)

10 role agents picked from **The Agency** pack (github.com/msitarzewski/agency-agents, MIT, commit dca2ec4, Dec 3 2026). Picked Dec 18 to fill gaps the skills in `.claude/skills` don't cover. Each file has a "PolishOS note" on top; `CLAUDE.md` always wins.

| Agent | Use it for |
|---|---|
| reality-checker | Last check before "done" / go-live; wants proof |
| ai-code-security-auditor | Leaked keys, weak RLS, prompt injection |
| payments-engineer | Stripe: charges, Terminal, webhooks, refunds, Billing |
| privacy-engineer | Client + staff personal data, masking, consent |
| database-reliability-engineer | Backups, restore tests, safe migrations |
| i18n-engineer | English / Vietnamese words + formats |
| mobile-release-engineer | iPhone + Android app shipping |
| sales-discovery-coach | Salon demos + sales calls |
| customer-success-manager | Salon onboarding, check-ins, churn |
| legal-compliance-checker | Texting consent, tip laws, privacy vs code (not legal advice) |

Skipped on purpose (already covered): design/UX/UI (design skills), accessibility (`guidance:wcag`), business plan, pricing, marketing, brand (`founder-*`), code review + security review (built-in), project management. Add more from the pack only when a real gap shows up.

## Skills from Tekkiiiii/the-agency (Dec 18)

Oliver's link was github.com/Tekkiiiii/the-agency (MIT, commit 36b8ed3). That pack is a whole system (installer, hooks merged into settings.json, status-line mods, its own project-lead agents). NOT installed: it would fight our CLAUDE.md, the project threads and our own `/ship` `/kickoff` skills. Only these plain skills were copied into `.claude/skills/` (each keeps its own LICENSE; credits in the pack's CREDITS.md):

| Skill | Use it for |
|---|---|
| grammar-checker-vi | Check Vietnamese spelling, accents, punctuation in `vi.json` + docs |
| translationese-cleaner-vi | Make Vietnamese sound natural, not translated from English |
| style-guide-vi | Same words for the same thing everywhere in Vietnamese |
| humanizer-vi | Rewrite stiff Vietnamese so it reads like a person wrote it |
| supabase-postgres-best-practices | Supabase's own SQL, index, RLS rules (loads on `supabase/**`, `*.sql`) |
| next-best-practices | Vercel's own Next.js rules (loads on `app/**`) |
