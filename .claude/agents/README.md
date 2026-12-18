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
