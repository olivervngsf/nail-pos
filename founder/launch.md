# Launch: PolishOS first salons

> **Dec 17 2026 (Oliver): the free 30-day pilot is dropped too.** A salon pays from day 1 (Billing starts the plan at once). Lines below that say "free 30-day pilot" or "first 30 days free" are the old plan.

Today: Nov 20 2026 (Fri). Owners: **O** = Oliver, **E** = Elang, **L** = Laura.

## 1. Test before spending (the cheapest real test)
- **10 free fee checks in 3 weeks** (Nov 23 – Dec 13). No product needed, costs $0.
- **Success line:** 10 fee checks done → **3 owners agree to start a 60-day trial** (30%). Panel says 40% (upper bound).
- If fewer than 2 of 10: don't spend on readers/travel; go back to `/founder-offer` (and listen to why).

## 2. Countdown (critical path = ★)
| Week | Task | Who | Done by |
|---|---|---|---|
| Nov 23 | 2-step login + spending alerts everywhere (go-live §1) | O+E | Nov 24 |
| Nov 23 | ★ Write 30 owner names; start fee checks | E | Nov 27 |
| Nov 30 | ★ Live database on (Supabase Pro, `LIVE_DB_URL`, run workflow) (§2) | O | Dec 4 |
| Nov 30 | Fee sheet (1 page EN/VI) + flyer | E+L | Dec 4 |
| Dec 7 | ★ Site on live keys + live sign-in (§3–4) | O | Dec 9 |
| Dec 7 | ★ LLC/EIN; Twilio → business | O | Dec 11 |
| Dec 14 | ★ Stripe live + webhooks button (§5); order 3 loaner S710 | O | Dec 18 |
| Dec 14 | Lawyer reads terms/privacy/texts (§7) | E | Dec 31 |
| Dec 14 | **Decide final price** (pricing.md: one price $49 for every salon; decided Dec 12) — tell Claude before any owner opens Billing | O+E | Dec 16 |
| Dec 21 | Sentry + alerts (§8); proof-of-consent build (texting 4c) | O | Dec 23 |
| Dec 21 | **Hide non-core features for pilots** (board: one thing = checkout + pay) | O | Dec 23 |
| Dec 28 | ★ Soft open: run a full fake day at a friendly salon after hours | O+E | Jan 3 |
| Jan 5 | Marketing calendar starts (marketing.md) | E | — |
| **Jan 12** | ★ **Salon #1 live** (old POS stays on) | E | Jan 12 |

## 3. Launch-day run sheet (Salon #1, Mon Jan 12)
- 8:30 E arrives; O on phone/laptop.
- 9:00 setup steps (go-live §10): invite → info → menu import → staff + PINs → reader → printer → devices → $1 test + refund.
- 10:00 first real ticket on PolishOS; old POS ready beside it.
- 12:00 first two-tech tip split checked by hand.
- 18:00 close day together; print payout sheet; each tech checks own pay by PIN.
- If reader fails → pay link / old terminal. If Wi-Fi drops → keep going (offline), watch sync. If app error → old POS, O fixes tonight.
- 19:00 O+E: write every stuck moment; fix list.

## 4. First 30 days
| Week | Track | Change if |
|---|---|---|
| 1 | tickets/day on PolishOS vs old POS; stuck moments | <50% of tickets on PolishOS by day 7 |
| 2 | tech pay questions; payout errors (must be 0) | any wrong pay = stop + fix |
| 3 | fee checks done; trials started | <1 trial/week |
| 4 | owner: "would you keep it?" | "no" → why, fix before salon #4 |
Reviews: **day 7** (does checkout work on a busy day?), **day 14** (do techs trust the pay sheet?), **day 30** (is the owner ready to turn the old POS off? would they introduce 2 owners?).
