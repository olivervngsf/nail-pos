# Test accounts

**Two databases, same phones (Nov 20):**
- **polishosapp.com = LIVE database**: salon **Lotus Demo Nails** (demo data, `demo_live.sql`). Phones below sign in with code 123456 (live Supabase → Auth → Phone → Test Phone Numbers). 555-010-0009 = **demo admin** (Founder Admin). Lotus Demo Nails + 0001…0008 STAY for good (Oliver, Dec 18: sales demo next to real salons); only the 0009 demo admin goes before the first real salon (`docs/go-live-plan.md`).
- **Preview links (PRs) = TEST database**: salon **Lotus Test Nails** (below).
- Founders sign in with their own real phone (real text code) or email + password.

## Test project

PIN 123456 for everyone in the salon (test only; set Nov 18). To give someone a new PIN: `docs/pin-help.md`. The admin (…0009) has no salon, so no PIN.

Salon: **Lotus Test Nails** (`supabase/seed/test_salon.sql` + `test_salon_activity.sql`). Sign in at /login with the phone, code from Supabase Auth > Phone > Test Phone Numbers (no real text, $0).

| Phone | Who | Code | PIN |
|---|---|---|---|
| 555-010-0001 | Owner (Lan) | 123456 | 123456 |
| 555-010-0002 | Manager (Mai) | 123456 | 123456 |
| 555-010-0003 | Front desk (Hanh) | 123456 | 123456 |
| 555-010-0004 | Linh (tech) | 123456 | 123456 |
| 555-010-0005 | Kim (tech) | 123456 | 123456 |
| 555-010-0006 | Tuan (tech) | 123456 | 123456 |
| 555-010-0007 | Vy (tech, license expires soon) | 123456 | 123456 |
| 555-010-0008 | Thao (booth renter) | 123456 | 123456 |
| 555-010-0009 | Platform admin (no salon) | 123456 | – |

Gift cards: `LQTU-TEST-CARD-X25P` ($55 left), `LQTU-TEST-CARD-X99G` ($25), `LQTU-TEST-CARD-X55H` (used up).

Test codes expire Jan 31, 2027 (Supabase setting). Refresh the 3 weeks of history around today: re-run `supabase/seed/test_salon_activity.sql`.
