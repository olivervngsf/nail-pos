---
version: alpha
name: PolishOS
description: >
  Compact, calm, Apple-like POS for Vietnamese-run nail salons. This file DESCRIBES
  the existing kit; it is not a source of values. Source of truth = design/kit/kit.css
  (synced to src/styles/kit.css by `npm run kit:sync`). If this file and kit.css
  disagree, kit.css wins and this file gets fixed.
colors:
  primary: "#16161A"        # --ink: text, primary button, chosen chip
  on-primary: "#FFFFFF"
  ink-soft: "#5E5E66"       # --ink-soft: secondary text, captions, labels
  muted: "#6E6E76"          # --muted: hints, placeholder, disabled (4.5:1 on white). Field/chip/switch edges = kit --line-strong #86868E (3:1)
  line: "#E8E8EE"           # --line: hairlines, borders, dividers
  paper: "#FFFFFF"          # --paper: cards, drawers, fields
  surface: "#F6F6F8"        # --surface: app background behind cards
  fill: "#F0F0F4"           # --fill: normal button fill, hover, active menu
  success: "#2F9E44"        # --jade: paid, online, switch on
  success-soft: "#EAF5EC"   # --jade-soft
  warning: "#E8590C"        # --orange: warnings, offline (never body text)
  warning-soft: "#FDEEE6"   # --orange-soft
  error: "#E03131"          # --red
  success-text: "#1F7A33"   # --jade-text: green words on light backgrounds
  warning-text: "#B5470A"   # --orange-text: orange words on light backgrounds
  error-text: "#C92A2A"     # --red-text: red words on light backgrounds
typography:
  money:
    fontFamily: Inter
    fontSize: 34px
    lineHeight: 40px
    fontWeight: 700
    letterSpacing: -0.03em
  h1:
    fontFamily: Inter
    fontSize: 26px
    lineHeight: 32px
    fontWeight: 600
    letterSpacing: -0.03em
  h2:
    fontFamily: Inter
    fontSize: 18px
    lineHeight: 24px
    fontWeight: 600
    letterSpacing: -0.02em
  body:
    fontFamily: Inter
    fontSize: 15px
    lineHeight: 1.5
    fontWeight: 400
    letterSpacing: -0.01em
  caption:
    fontFamily: Inter
    fontSize: 13px
    lineHeight: 20px
    fontWeight: 400
  eyebrow:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: 500
rounded:
  sm: 9px       # --r-sm: buttons, menu items
  md: 12px      # --r-md: groups, toast
  lg: 16px      # --r-lg: cards, tiles
  pill: 999px   # chips + pills ONLY (never dropdowns)
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px      # phone gutter
  xl: 20px      # card padding
  xxl: 32px     # settings page gaps
motion:
  fast:
    duration: 140ms
    timingFunction: cubic-bezier(.2,.8,.2,1)
  mid:
    duration: 220ms
    timingFunction: cubic-bezier(.2,.8,.2,1)
  slow:
    duration: 360ms
    timingFunction: cubic-bezier(.2,.8,.2,1)
  out:
    duration: 180ms
    timingFunction: cubic-bezier(.4,0,.9,.5)
  out-slow:
    duration: 240ms
    timingFunction: cubic-bezier(.4,0,.9,.5)
  move:
    duration: 360ms
    timingFunction: cubic-bezier(.45,0,.55,1)
  pulse:
    duration: 700ms
    timingFunction: cubic-bezier(.2,.8,.2,1)
  count:
    duration: 600ms
    timingFunction: cubic-bezier(.2,.8,.2,1)
components:
  button:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.primary}"
    rounded: "{rounded.sm}"
    height: 36px
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.sm}"
    height: 44px
  button-ghost-hover:
    backgroundColor: "{colors.fill}"
    textColor: "{colors.ink-soft}"
  input:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.primary}"
    rounded: 10px
    height: 40px
  select-toolbar:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.primary}"
    rounded: 8px
    height: 32px
  chip:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.primary}"
    rounded: "{rounded.pill}"
    height: 32px
  chip-on:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.pill}"
  pill-ok:
    backgroundColor: "{colors.success-soft}"
    textColor: "{colors.success-text}"
    rounded: "{rounded.pill}"
    height: 26px
  pill-warn:
    backgroundColor: "{colors.warning-soft}"
    textColor: "{colors.warning-text}"
    rounded: "{rounded.pill}"
  card:
    backgroundColor: "{colors.paper}"
    rounded: "{rounded.lg}"
  app:
    backgroundColor: "{colors.surface}"
  divider:
    backgroundColor: "{colors.line}"
  placeholder:
    textColor: "{colors.muted}"
  status-good:
    textColor: "{colors.success}"
  status-watch:
    textColor: "{colors.warning}"
  status-bad:
    textColor: "{colors.error}"
  error-words:
    textColor: "{colors.error-text}"
  toast:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    rounded: 14px
---

## Overview

PolishOS: POS for Vietnamese-run nail salons. Users = senior, low-tech staff + busy owners.
Look = compact, calm, Apple-like (v4, Nov 17). Flat surfaces, soft shadows, ONE dark main
button per screen, colour only for meaning. Fast, consistent, reliable on strong, weak or no internet.

**Where things live (do not duplicate):**
- Values: `design/kit/kit.css` (tokens + every component class). Synced copy `src/styles/kit.css` (generated, never edit).
- React pieces: `src/components/kit/index.tsx` + `DatePicker.tsx` / `TimePicker.tsx` (Button, Field, PinKeypad, Drawer, TopBar, Banner, Toast, TimePicker, Skeleton, DrawCheck…). Preview at `/kit`.
- Screen rules: `docs/design-spec.md` + `design/<flow>/*.dc.html`. House rules: `CLAUDE.md`.
- `src/app/globals.css` = reset, real-screen sizing, app-only classes. Never new tokens there.

## Colors

- **Primary / ink (#16161A):** text, the main button, chosen chip.
- **Ink-soft / muted:** secondary text / placeholder + disabled only (never text people must read).
- **Surface → paper:** grey app background, white cards on top.
- **Success / warning / error:** meaning only. Words in colour use the `-text` shades (`--jade-text`, `--orange-text`, `--red-text`), which are dark enough to read. Never colour alone: pair with the `StatusIcon`
  (good = blue ✓, watch = yellow !, needs us = red ✕, not set up = dashed grey ring).

## Typography

Inter only. Weight rule: **body text = regular 400**; emphasis inside text = **500** (Oliver, Dec 14:
not everything bold); **semibold 600** = titles, names, buttons. **Bold 700 only on purpose**: big money,
KPI numbers, totals, codes. Headings sit tight (1.1–1.3 line height), body 1.5 (see T6, P5). Money is always tabular
numbers. Hours have no space: "24h", "3h 20 min left".

## Layout

- Every screen works at phone 390, tablet 820, desktop 1280. No sideways page scroll.
- Mouse screens = compact (button 36, primary 40, input 40, chip 32).
  Touch (`pointer:coarse`) = 44px+ taps, inputs 16px+ (iPhone zoom).
- Phones < 600px: left menu becomes a bottom tab bar. Wide tables become one card per row.
- Top bar rule: `TopBar` title + one short fact, built-in Back, ONE dark action far right.

### Layout rules (Dec 15, Oliver: "one is full width, one with max-width")

Two page widths, nothing else. Every desk/owner page wraps the area under its `TopBar` in kit `<Page width>`.

| Rule | What it means |
| --- | --- |
| L1 · Two widths | `full` = work surfaces where width shows more work: Calendar (day/week/month), Today Board, Close day, Clients list (table + side panel), Founder Admin Salons. `contained` = pages people read down: Today list, Checkout home, Numbers, Payout sheet, Gift cards, Client page, My earnings, Founder Admin home/system/salon/support. Content max `--page-max` 1200px, `width: 100%`, centered. |
| L2 · Top bar stays full | The `TopBar` always spans the whole width (title left, main button far right). Only the content under it is centered. |
| L3 · Pick one, never hand-make | A new page picks `full` or `contained` with `<Page>`; no hand-typed `max-width` on a page box. Small things keep their own width inside (a 520px PIN slip). Side padding = `--page-pad` (24px, 16px on phones). Every screen with the left menu uses `<Page>`, error and lock states too; the ticket/pay steps use `full` (they lay out their own columns). Only Settings + Profile (own window), the tech phone and full-screen sign-in gates keep their own sizes. Guards: `e2e/page-width.spec.ts` (widths at 1920) + `npm run design:check` (no bare `<main>` on a desk screen). |

## Elevation & Depth

Three shadows only: `--shadow-sm` (buttons), `--shadow` (cards), `--shadow-lg` (drawers, windows).
Settings = a centred window with a dim over the whole app (z 40/41).

## Shapes

- `sm 9` buttons · `md 12` groups · `lg 16` cards.
- Dropdowns are **square with a soft corner**: `select.inp` (40px, 10px corner) or `.sel` (32px, 8px). Never a pill.
- Chips + pills stay round, everywhere.

## Motion

Kit tokens only, never a raw time or curve. Enter = `--ease`; leave = `--ease-exit`, quicker.
`fast` press/hover/colour · `mid` pop-ups/toggles · `slow` drawers/sheets/pages. Never over 400ms.
Closing fades out via `startLeaveWatch` (`src/lib/motion.ts`); new overlay class → add to `LEAVERS`.
Menu "you are here" (Dec 15): kit `NavIcon` = outline at rest, FILLED for the page you are on (desk left menu, phone bottom bar, tech tabs, one set). The fill grows in from `--nav-pop` while the outline fades (`mid`), the moment you tap. Hover = darker words only, never a fill, so only one item ever looks picked. Active label weight 500. Live sample: Design System artifact → LeftMenu + PhoneTabs cards (not in the app).
Reduced motion = instant.
JS animation (Motion library, `motion`): only via `src/lib/motionTokens.ts` (`mt.*`, `fx.*`, same tokens) and `m.*` elements; CSS stays the default.

**The 16 rules (Dec 13, Oliver).** Tokens in kit.css: `--ease-move` (ease-in-out), `--press` .97, `--pop-from` .95, `--stagger` 30ms, `--t-pulse` 700ms, `--t-count` 600ms (numbers counting up: the only motion over 400ms, digits only, see Polish P7).

| # | Rule | Where it lives |
|---|---|---|
| 1 | Enter = ease-out | `--ease` on every enter |
| 2 | Pop-ups + dropdowns 150–250ms | `--t-mid` (popIn) |
| 3 | Lists settle in, 30ms apart | `STAGGERS` (motion.ts) + globals.css; kit `.stagger` |
| 4 | Press = scale .97 | motion.ts press watcher (every button/tile); `data-nopress` opts out |
| 6 | Details settle in after the panel | `.stagger` on the panel body |
| 8 | Success = one soft ring | kit `.pulse-ok`, `.okmark.glow`, `.bw-check` |
| 9 | Moves = ease-in-out | `--ease-move` (calendar blocks, sliding pill, shared element) |
| 10 | Pop-ups start at .95, never 0 | `--pop-from` |
| 11 | Pop-ups grow from their button | motion.ts sets `--origin` (`POPS`) |
| 12 | …and shrink back into it | `.lv-pop` keeps `--origin` |
| 13 | No bounce | no overshoot keyframes, no springs |
| 14 | No tween while held | `.cb.drag`, `[data-dragging]` = transition none |
| 15 | Leave ≥20% quicker | `--t-out`, `--t-out-slow` |
| 16 | States overlap | kit `Swap` (booking steps, Day/Week/Month) |
| 18 | Icons crossfade + blur | kit `IconSwap` (SaveCheck, SyncPill, StatusIcon) |
| 20 | Tapped thing grows into what it opens | `shareGo` + `data-share` / `data-share-to` (src/lib/sharedNav.ts); in one screen `m.div layoutId` + `mt.move` |
| Live | In the chair = blue light running round the card (kit `.trace-over`, `--t-trace` 3.6s loop) + `--live*` fill with time used; over time, not finished = orange `.trace-over.late`; ready to pay (Finish) = solid `--ready-fill`, still, one orange `.lap.or` on Finish (`useLaps`, never on load) | Oliver, Dec 14: one in-chair state, trace always on |

Skipped on purpose: #5 knob stretch, #7 arcs, #19 rubber band. #17 masks = marketing / onboarding pages only.

## Voice & Content Strategy

Plain words, short. English first, Vietnamese for staff (every string in `en.json` + `vi.json`).
Every ticket shows tip + any card fee. Status says what really happened ("Receipt texted to ••7011").

## Components

- **Buttons** → `@src/components/kit/index.tsx` (Button) — `button`, `button-primary`, `button-ghost-hover`
- **Inputs / selects** → `@src/components/kit/index.tsx` (Field) — `input`, `select-toolbar`
- **Chips / pills / status** → `@design/kit/kit.css` — `chip`, `chip-on`, `pill-ok`, `pill-warn`, `status-good`, `status-bad`
- **Cards** → `@design/kit/kit.css` — `card`
- **Banner + Toast** (always with an X) → `@src/components/kit/index.tsx` (Banner, Toast) — `toast`
- **Settings rows + dialog** → `@src/components/kit/index.tsx` (SettingSection, SettingRow, Dialog) — see Settings rules below
- Full list + previews: `/kit` and the live Design System artifact.

## Settings rules (Dec 13, "Settings like Claude")

One look for every page inside the Settings window, copied from how Claude's own Settings behave.

- **R1 Setting row**: `SettingRow` = label + one grey line on the left, ONE control on the right (Switch, small Button, `.sel` dropdown, or value + ›). Hairline between rows. Never a hand-made `*-row` class.
- **R2 Section**: `SettingSection` = plain sentence-case heading + optional grey lead line. No card around rows, no ALL CAPS eyebrow, 32px between sections.
- **R3 Save**: switches, chips and dropdowns save the moment they change (`useInstantSave` + `SavedFlash`: "Saved ✓" where ✓ Save sits). Text fields and multi-field forms use the header ✓ Save (`SaveCheck`). Never a Save button at the bottom of a page.
- **R4 Go deeper**: a list item, a long form or anything with its own rows = a sub-page in the same window with "‹ parent" back. No side drawer stacked on the Settings window.
- **R5 Focused task**: 1–3 fields, one outcome (add a device, text an invite, cancel a plan) = `Dialog`: title + X, fields, one full-width button, one help line. Inside the Settings window EVERYTHING opens as a box in the window, never a side panel (Oliver, Dec 13): a kit `Drawer` there turns itself into a wider box (`.dlg-panel`: body scrolls, Cancel + Save bottom right) via the `InWindow` context that `SettingsWindow` sets.
- **R6 Page top**: title only (+ one grey line). At most one action button, top right. No stat tiles, no Saved pill, no second big heading.
- **R7 Tables**: plain table, grey column heads, a small tag for "You / Current", row → sub-page. Phones: one card per row.
- **R8 Quiet**: no NEW badges, no shadows on rows, colour only for a switch that is on, a status icon or danger. The left menu splits groups with a thin line, no headings.

## UX laws (Dec 14, Oliver: the 20 laws, always apply)

Check every new or changed screen against this list. One line = what the law means here.

| # | Law | In PolishOS |
|---|---|---|
| 1 | Aesthetic-usability | Calm, tidy screens feel easier and get forgiven more. Kit only, no hand-made bits. |
| 2 | Proximity | Things that belong together sit close; space groups, not lines or boxes. |
| 3 | Von Restorff | Only what needs action stands out (late, checked in, ready to pay, money errors). Everything else stays quiet. One dark button per screen. |
| 4 | Zeigarnik | Unfinished work stays visible until done: open tickets, not saved, setup steps left, missing clock-outs. |
| 5 | Tesler | The app carries the hard part (tip split, commission, card fee, payout math, reminders), never the owner or tech. |
| 6 | Prägnanz | Simplest shape wins: one card per thing, one icon per status, no decoration. |
| 7 | Serial position | Most-used action first or last in a list/bar; main button always far right / bottom. |
| 8 | Progressive disclosure | Basics first; rare options behind More, a sub-page or "Show details". |
| 9 | Common region | One card or panel per subject (one ticket, one tech, one client). |
| 10 | Goal-gradient | Show how close the job is: "Step n of 5", checkout steps, setup progress, "left to pay". |
| 11 | Similarity | Same look = same kind of thing: status colours, chips, money, tags look the same on every screen. |
| 12 | Recognition over recall | Pick, don't type: faces, service chips with price, recent clients, last tech, saved printer. |
| 13 | Pareto | The daily 20% (new ticket, charge, book, clock in, check in) is 1 tap from home. |
| 14 | Occam's razor | Remove a field, step or setting before adding one. |
| 15 | Parkinson's law | Short tasks feel short: sensible defaults, no extra confirm steps, autofill. |
| 16 | Uniform connectedness | Linked items share a line, frame or colour (booking → ticket → receipt; tech → their clients). |
| 17 | Paradox of the active user | Staff never read help. The screen itself says the next step; one big next action. |
| 18 | Cognitive load | One job per screen, few choices, plain words, EN/VI. Hide what isn't needed now. |
| 19 | Default effect | Pick the safe, common choice for them (usual tip, usual tech, card, print receipt). Defaults must be fair to the client and tech. |
| 20 | Peak-end | Make the peak (paid) and the end (receipt, close day, booked screen) feel good and clear. |

Laws never beat the house rules: fair tips, nothing hidden, honest reviews, offline first.

## Polish rules (Dec 14, Oliver: "small details, together they make it feel complete")

From a designer's 9 tips, adapted for a POS staff use all day. Check every new or changed screen.

| # | Rule | In PolishOS |
|---|---|---|
| P1 | No repeat labels | Delete an eyebrow / small caps label that says the same as its title or the page name. Keep one only when it adds something (a date, "Client" above a name). |
| P2 | Fewer lines | A surface gets a background OR a border, never both. Space groups things (law 2); hairlines only for table rows, inputs, setting rows and a scrolling footer. Pop-ups = shadow only. No line under the drawer header or the left menu. |
| P3 | Nothing blinks forever | No pulsing dots. Working = kit `.spin-sm` only while it really works (syncing, waiting for the card, checking Stripe). OK = still check `.pill-ic` ✓ + its word, never a green dot. `.pulse` beats 3 times and stops (old boards only). One written exception (Dec 14, Oliver): live sessions get kit `.trace-over`, a light running round the card: blue while in the chair, orange (`.late`) when over time and not finished. Still coloured edge with reduced motion. Ready to pay is still (solid amber fill). |
| P4 | One clear main button | One dark `.btn.primary` per screen, 44px on a mouse, 48px on touch, far right / bottom (law 7). Everything else = plain or ghost. |
| P5 | Room to breathe | Body line-height 1.5 (`--lh`), captions + hints 20px, 8px rhythm. Mouse screens stay compact in height, not in leading. |
| P6 | Gradient + grain, rarely | No glows. Kit `.lux` (two-stop wash + film grain `--grain`) or `.lux.warm` only on special moments: sign-in, the Paid card, the booking page top. Never on work screens, lists or tables. |
| P7 | Numbers come alive | Dashboard numbers count up once when they show (`COUNT` in motion.ts: `[data-count]`, `.stat .v`, Numbers KPIs, Checkout strip), `--t-count` 600ms ease-out; the headline (`data-count="hero"`: Paid total, admin today) 1.5x slower so the eye rests there. Cards settle in one after another (`STAGGERS`). Reduced motion = final number at once. |
| P8 | Skipped: 3D tilt with the cursor | Staff tap; a moving target hurts precise taps and phones have no cursor. Marketing pages only, if ever. |
| P9 | One edge for titles and icons (Dec 18) | A small title over a group of rows starts where the row's first thing starts (its icon, avatar or word), never at the hover box or card edge. Title-to-icon gap = 0px. Kit does it: `.eyebrow` / `.lr-h` right before a card list (`.group`, `.lr-card`, `.lr-inset`) gets the row padding (16px); Settings list + profile pop-up + side menu dividers use the same inset as their rows. A plain list (no card, `.srow`, `.lr-open`) = title at 0, rows at 0. Hand-made section? Match its row padding. Guard: `e2e/one-edge.spec.ts`. |

Guard: `npm run design:check` fails if a screen uses the `pulse` class, a pulsing `dot`, or a raw `infinite` animation outside spinners + skeletons.

## Practical rules (Dec 14, Oliver: "20 practical design tips", adapted)

From a designer's 20 quick tips. Kept only what fits a POS staff use all day; each says where it lives.
**Summary:** 8 already true (kit / tokens / P-rules), 10 new rules (T1, T3, T5, T8, T10, T11, T14, T15, T18, T19), 2 skipped (dark mode, landing CTAs).

| # | Tip | Rule in PolishOS | Status |
|---|---|---|---|
| T1 | Left-align long text | Center only 1–2 short lines (success title, empty state, booked screen hero). Help text, notes, paragraphs, drawer bodies = left. | New |
| T2 | Text fills half the button | Kit sizes keep it: 36px button / 14px text, 44px main / 15px. Never shrink text in a big button or grow it in a small one; use the kit size. | Covered (kit) |
| T3 | Keep body text regular | Body 400, emphasis 500, titles + buttons 600, 700 only for big money / KPIs / codes (see Typography). No whole paragraphs in 600. | New |
| T4 | Tint your greys blue | Kit greys are already cool (`--ink-soft` #5E5E66, `--muted` #6E6E76, `--line`, `--surface`, `--fill`). Never a plain #888 / #ccc / #eee: use the tokens (`design:check` counts hex). | Covered (kit) |
| T5 | Keep Delete far from Save | Remove / Archive / Cancel booking / Void sit far LEFT (or on their own row), Save / main action far RIGHT, with space between. Every one asks first ("Yes, remove") or gives Undo. Pattern: Service menu drawer. | New |
| T6 | Tight headline line height | `.h1` 26/32, `.h2` 18/24 = 1.2–1.3. Big money 34/40. Body 1.5 (P5). | Covered (kit) |
| T7 | Layer your shadows | `--shadow-sm` / `--shadow` / `--shadow-lg` are each a hairline + near + far layer. Never hand-make a one-layer shadow. | Covered (kit) |
| T8 | Sentence case | Every heading, button, chip, table head and menu group = Sentence case ("Payout sheet", not "PAYOUT SHEET" or "Payout Sheet"). No `text-transform: uppercase` on new work; brand names keep their caps (Tap to Pay, Stripe). | New (old ALL CAPS labels to convert) |
| T9 | Tint text on colour | Words on a coloured block use that hue's dark shade (`--jade-text`, `--orange-text`, `--red-text`), never grey; white only on dark fills (ink, primary). | Covered (tokens) |
| T10 | Align on the baseline | A label beside a bigger number (KPI tile, total row, money + "left to pay") = `align-items: baseline`, not center. | New |
| T11 | Labels, not placeholders | Every field has a visible label (kit `Field label`). Placeholder = a format example only ("you@example.com", "(408) 555-0100"), never the only name of the field. | New (app mostly follows it) |
| T12 | One hue per colour | One jade / orange / red family (±10°); use the `-text` tokens, never a hand-typed near-copy (Dec 13 polish). | Covered |
| T13 | More padding on the sides | Buttons + chips: side padding ≥ text size (kit: 14px text / 14px sides, main 15 / 20). Text never touches a card edge on phones (16px min). | Covered (kit) |
| T14 | Say what buttons do | Verb + thing: "Save check-in", "Charge $45", "Add a 2nd", "Text the invite". Never OK / Submit / Yes / No / Proceed. "Done" only to close a mode (move bar, picker). A dismiss = "Got it". | New |
| T15 | More space above headings | A heading belongs to what follows: space above ≥ 2× space below (e.g. 32 above, 8–12 below). Settings sections already do this (R2). | New |
| T16 | Mute colours in dark mode | No dark mode yet. If it ever comes: lower saturation, never pure white text. | Skipped (no dark mode) |
| T17 | Right-align numbers | Money, counts, hours in columns = right-aligned + tabular (`.num`). Kit `.dtable` does it for every column but the first; a table that forces left must still put `.r` on its money columns. | Covered (kit) |
| T18 | Gap = small text's height | Space between a label and its value, or an icon and its word, ≈ the small text's height (6–8px). A bigger gap means a new group (law 2). | New |
| T19 | Add a CTA to empty states | Every empty state = what it is + why + ONE button to fix it ("No gift cards yet" → Sell a gift card). Kit `.empty` + `.btn`. Not for "nothing needs you" states (that's good news). | New |
| T20 | Bigger landing page CTAs | Marketing pages only (a future site). The app keeps P4: one 44 / 48px main button. Booking page Book button stays 48px. | Skipped (app) |

Sweep done (Dec 14, PR #307):
- T5: booking details drawer: Cancel booking is its own red button under Confirm / No-show and asks "Cancel Trang's 2:30 booking?" (Keep it / Yes, cancel); Remove break asks too. Right-click menu keeps Cancel last, in red, with Undo.
- T8: kit `.eyebrow` + every app label class = sentence case, 12px, 500, no caps tracking. Calendar "NEXT / FREE / BUSY" tags → "Next up / Free / Busy". Kept on purpose: the calendar corner source tags (WEB · PHONE · WALK-IN, Oliver Dec 13) and the printed slip's TICKET.
- T14: Today license alert "OK" → "Got it".
- T19: kit `Empty` takes `action`; Gift cards (none / no match), Settings → Devices, Pay rules now have their one button. Checkout, Clients, Photos, Card reader already had the button on the page.
- T10: already used on ~20 rows (kit `.line`, totals, booking ticket, client facts); new label + number rows must follow it.
- Left for their own threads: tech phone "same service twice?" says "No" (tech phone redo owns it).

## Role + flow rules (Dec 15, Oliver: from the tech phone)

- **F1 My job first**: each role's screen puts what THAT role does next on top. Something that is now another role's job (a finished ticket waiting for the desk to charge) moves below, as one quiet row: no fill, no trace, a small status tag, tap = details. Example: tech Home = next client on top, "Finished · the front desk charges $X" row under it.
- **F2 One dark button = my next step**: the main (dark) button is the step this person takes next. When their part is done, the dark button moves to their next job (the next client's Start), never stays on work that waits on someone else.
- **F3 Back goes where I came from**: a page opened from Home goes back to Home; from Calendar back to Calendar (same day). The back button says where ("‹ Calendar", "‹ Home"), and so does the button after a finished step ("Back to Calendar"). Pass the origin in the link (`?from=cal&d=<day>`), never guess it.
- **F4 One status everywhere**: a booking's status comes from one rule and reads the same on every surface (calendar block, hover card, details drawer, Today/Live board, tech phone). A finished ticket is "Ready to pay" everywhere, never "In chair" on one of them. Desk: `finishedOf` / `statusOf`; tech: `techKind`.
- **F5 Never a blank name**: a person with no (or an empty) name shows a word ("Walk-in"), never an empty gap. Use `name?.trim() || t("walkIn")`, never `??` alone.

## Honest states rules (Dec 18, from the flawless-ui-ux check)

Ideas taken from the `flawless-ui-ux` skill (github.com/smokeeaasd/flawless-ui-ux v3.0.0, MIT); the package itself is NOT installed (its init, 3-direction workshop and inspection CLI overlap our kit, `/board`, `/show` and Playwright). Our look rules above cover the visuals; these cover what a screen SAYS happened. Check every new or changed screen.

| # | Rule | In PolishOS |
|---|---|---|
| H1 | Four kinds of "nothing" | Never one message for all: **new** (no gift cards yet → Sell one, T19), **no match** ("No clients match 'Kim'" + Clear search; keep the search box), **not allowed** (lock screen saying who can open it, never the hidden names), **couldn't load** ("Couldn't load · showing the copy from 9:12 AM" + Retry; never "No tickets" when the pull failed). |
| H2 | Done means the server said so | "Paid", "Sent", "Saved ✓" only after the server/Stripe/Twilio answer. Before that = on this device ("Saved on this iPad · will send"). Money with no answer back (card reader timed out) = "Checking with Stripe…", never "Try again" until `/api/pay/status` says it didn't go through: no second charge. |
| H3 | Totals say what they add up | A total next to a filter or a part list says its scope: "Tips · Kim only", "Today so far · 2 of 3 devices synced". Never show a sum of the loaded part as the whole day. Zero ($0.00) and missing ("—", not synced) look different. |
| H4 | Keep what they typed | A failed save, a wrong PIN, a refused address or a lost connection never clears the form. Errors show after leaving the field or pressing Save, not on the first letter; the message says how to fix it ("Add the ZIP code"), and focus goes to the first wrong field. Phone, ZIP, PIN = text fields with a number keypad (`inputMode="numeric"`), never `type="number"`. |
| H5 | Something left the list? Say why | When an action moves a row out of the current view (ticket paid leaves Open, booking canceled leaves Not confirmed), show one line ("Trang's ticket is paid · moved to Paid today") and put focus on the next row, never lose the place or jump to the top. |
| H6 | Focus comes back | Closing a drawer, dialog or sheet returns focus to the button that opened it (or the next row if that one is gone). Esc closes. Nothing hidden stays tabbable. |
| H7 | Newest answer wins | A slow older search, pull or save must never overwrite a newer one (check the request id / query before applying). Rows keep their id as key, never the list position. |
| H8 | Say what you checked | Before/after shots at the same width, same data, same state. A screenshot proves the look, not that Tab, a screen reader or an offline save works: name what wasn't tried ("keyboard not checked"). Fix the cause found, the smallest change first, before restyling. |

## Do's and Don'ts

- Do use kit classes / components. Don't hand-make a menu, bar, button, chip, banner or `<select>`.
- Do add new tokens to `kit.css` first, then run `npm run kit:sync`, then update this file.
- Don't write raw hex, ms or cubic-bezier in screens or `globals.css`. `npm run design:check` fails if `globals.css` gains a hex colour or DESIGN.md stops matching kit.css.
- Don't name app classes after kit modifiers (`.ok`, `.on`, `.warn`).
- Do design + check phone, tablet AND desktop for every change.
- Do let every date filter pick any date or custom range, back and forward.
- Do check new or changed screens against the 20 UX laws above.
- Do check new or changed screens against the Polish rules (P1–P7) and Practical rules (T1–T20) above.
- Do check new or changed screens against the Honest states rules (H1–H8) above.
