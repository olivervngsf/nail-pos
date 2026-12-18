---
name: new-screen
description: >-
  Checklist for building or changing any PolishOS screen so it matches the house
  rules: kit pieces, TopBar rule, EN/VI words, offline outbox, motion tokens,
  status icons, privacy, phone/tablet/desktop, e2e. Use whenever building a page,
  drawer, Settings page or board-to-code work, or the user says "/new-screen".
argument-hint: "<route or screen name>"
---

# new-screen

Before code: read `DESIGN.md` (repo root: the look on one page), then the board/frame it comes from + `docs/design-spec.md`. Pixel match.

## Look
- Colours = kit tokens only (`var(--ink)`, `var(--jade-text)`…), never a typed hex: `npm run design:check` fails if globals.css gains one.
- Only kit pieces (`src/components/kit`): Button, Field, Banner, Toast, TopBar,
  TimePicker, Skeleton, DrawCheck… Never hand-make a menu, bar, button, chip, banner.
- TopBar: `title` + `fact` (never the salon name), `back` built-in, ONE dark
  `action` far right. No second h1.
- Dropdowns = `select.inp` or `.sel` (square, soft corner). Chips stay round.
- Weights: 600 default, 700 only for big money / totals / codes.
- Hours: "2h", never "2 h". Status = `StatusIcon` (never colour alone).
- Motion = kit tokens only (`--t-fast/mid/slow`); new overlay → add to `LEAVERS`.
- "Loading…" → kit `Skeleton` / `aria-busy`.

## Settings pages
- Opens INSIDE the Settings window (`/settings/*`), never a full page.
- Save = `SaveCheck` in the header slot. Back says where ("‹ Settings").
- Add to `GROUPS` in `SettingsShell.tsx` + `canOpen` by role.
- Work tools (payout sheet, gift cards) aren't Settings → `LeaveLink`.

## Data
- Writes go through the outbox (`enqueue` + `registerHandler`), work offline.
- Money in integer cents (`src/lib/money.ts`). Test copy = sample data when no Supabase.
- Client phone ••last4 / masked email unless owner.

## States (DESIGN.md H1–H8)
- Empty = new / no match / not allowed / couldn't load: four different messages.
- "Paid / Sent / Saved" only after the server answers; money with no answer = check status, never charge again.
- Totals say their scope; $0 ≠ not synced. Failed save keeps what was typed.
- Row leaves the list → say why + focus the next row. Drawer closes → focus back on its button.
- Older answers never overwrite newer ones; keys = ids.

## Words
- Every string in `src/i18n/en.json` + `vi.json` (same keys). Plain words.

## Devices + tests
- Phone 390 · tablet 820 (upright + sideways) · desktop 1280. Taps 44px+ on
  touch, inputs 16px+, no sideways scroll, wide tables → one card per row on phones.
- Add desk screens to `e2e/screens.ts`; e2e spec for the main job; unit test
  for any math in `src/lib`.
- `npm run build` + `npm test` + the new e2e green → then `/show` (same width + data before/after; say what wasn't checked, e.g. keyboard).
- Demo salon: the change must also show on Lotus Demo Nails on live (Oliver demos with it). If the screen needs data the demo lacks, add demo rows to `supabase/seed/` (demo ids only) and tell Oliver which file to run.
