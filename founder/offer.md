# Offer: switch-over offer (PolishOS)

> **Dec 17 2026 (Oliver): the free 30-day pilot is dropped too.** A salon pays from day 1 (Billing starts the plan at once). Lines below that say "free 30-day pilot" or "first 30 days free" are the old plan.

> **Dec 12 2026 (Oliver + Elang): the Founding Salon offer is dropped.** One price for every salon ($49/mo). No $39 founding price, no "first 10" countdown. The setup help (run-alongside, loaner reader, we switch you, fee check, guarantee) stays as the **switch-over offer**. The simulated panel was run on the old pitch, which still had the $39 price; year 1 at one $49 price = -$4,149 (CFO line 3).

Method: the Offers lens (value equation + stack), summarised in our own words.

## 1. Problem list (buyer's words; from panel v1 + competitor complaints)
Before buying
1. "Who are you? A new company could close and take my data." (9 of 19 no's = trust)
2. "I want to see an owner I know using it first."
3. "My POS mostly works; switching is all risk."
4. "Older staff won't learn a new system."
5. "Is your card rate really cheaper than what I pay now?"
6. "I'm locked in a processor contract with an exit fee."
7. "$299 reader before I see any benefit."
8. "My current POS is $40, why $49?"
9. "No Reserve with Google / marketing like my agency."
During
10. "What if the internet drops on a busy Saturday?"
11. "Who picks up when it breaks, in Vietnamese?"
12. "Moving my client list, gift cards, menu is a lot of work."
13. "Techs fighting about turns and tips during the switch."
14. "I don't have time to set up software."
After
15. "Will tips and services go missing like my old app?"
16. "Will the price go up after the promo?"
17. "Can I leave with my data?"
18. "Will the company still be around next year?"

## 2. Solutions, scored (value 1–5 / cost 1–5)
| # | Solution | Value | Cost | Keep? |
|---|---|---|---|---|
| 1,2,18 | Reference salon list: call or visit a live salon (after salon #1) | 5 | 1 | ✅ |
| 3,4,13 | 60-day run-alongside: keep old POS + terminal until techs are ready | 5 | 1 | ✅ |
| 7 | Loaner S710 reader during trial (pool of 3 readers ≈ $900 once) | 4 | 2 | ✅ |
| 12,14 | We move clients/menu/staff + in-person setup (already planned) | 5 | 2 | ✅ |
| 10,11 | Elang at the desk on first busy Saturday + Zalo group | 5 | 3 (time) | ✅ (caps volume ≈ 3/month) |
| 5,6,8 | Free fee check on 3 months of statements, exit fee included | 5 | 1 | ✅ |
| 5,8 | Guarantee: after 90 days, if plan + card fees aren't lower than before, plan free until they are | 4 | 1–2 | ✅ |
| 17 | Data export any time, in writing | 4 | 1 | ✅ (built) |
| 16 | Price promise: $49, same for every salon, no promo that jumps later | 3 | 1 | ✅ (no founding discount, dropped Dec 12) |
| 6 | Pay their exit fee | 4 | 5 ($200–1,000+) | ❌ (wait for contract end instead; note end date) |
| 9 | Reserve with Google | 3 | 5 (partner approval) | ❌ for now (V1.1) |
| 9 | Marketing posts/SEO | 2 | 5 | ❌ (don't compete with agencies) |

## 3. The stack
- **Core (outcome, not features):** "Your techs trust their pay. No more tip fights. You see every dollar, every fee."
- **Bonus 1 – Run it next to your old POS for 60 days** (kills: switching risk, older staff).
- **Bonus 2 – We switch you over**: clients, menu, staff, PINs moved; loaner card reader (kills: setup work, $299 upfront).
- **Bonus 3 – Free fee check** on your own statements (kills: "is it really cheaper").
- **Guarantee:** after 90 days, if plan + card fees are not lower than your old bill, the plan is free until they are. Plus: data export any time, no contract.
- **Real limit:** Elang sets up ~3 salons a month in person (no "first 10" countdown; dropped Dec 12).

## 4. Guarantee cost (CFO check)
- Worst realistic case: 3 of the first 10 salons claim, 3 free months each at $49 = **$441**. Cheap.
- Bigger hidden cost: Elang's Saturdays + travel; and the loaner readers ($900 once, reused).

## 5. Value equation (1–10), before → after
| | v1 pitch | Switch-over offer | moved by |
|---|---:|---:|---|
| Dream outcome | 6 | 7 | outcome headline (trusted pay) |
| Perceived likelihood | 3 | 6 | reference salon, fee check, guarantee |
| Time to result | 5 | 6 | in-person setup + Saturday on-site |
| Effort / sacrifice | 3 | 7 | run-alongside, we switch you, loaner reader |

## 6. Re-test (same 20 simulated buyers, same seed)
(filled after the run)
- **Before (v1 pitch): 1 buy · 19 pass (5%).** After (switch-over offer, tested with the old $39 founding price): **8 buy · 12 pass (40%)**. Same 20 cards, seed 500646. v1 kept in `panel-v1/`, new run in `panel/`.
- Moved most: small salons 0% → 71%, mid 11% → 33%, Square users 0% → 67%, "happy enough" 0% → 40%, deal hunters 0% → 100%.
- Did NOT move: big salons (0 of 4), locked processor contracts (0 of 3), paper-and-calculator (0 of 3), word-of-mouth-only (0 of 2). They need a named salon they know, not a better offer.
- Objection that grew: **"what if the internet drops?"** The new pitch forgot to say it works offline (v1 had it). Put it back: "Keeps taking tickets with no internet; syncs when it's back."
- Still a no: Reserve with Google / marketing (3 buyers). Not built; don't promise it.
- Honest limit: simulated buyers lean agreeable; treat 40% as a ceiling. Real target for Elang: 3 of 10 owners shown the offer start a trial.
