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
  muted: "#8E8E96"          # --muted: placeholder + disabled only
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
    fontSize: 11px
    fontWeight: 600
    letterSpacing: 0.06em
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

Inter only. Weight rule: **semibold 600 = default emphasis** (titles, names, buttons, `<b>`).
**Bold 700 only on purpose**: big money, KPI numbers, totals, codes. Money is always tabular
numbers. Hours have no space: "24h", "3h 20 min left".

## Layout

- Every screen works at phone 390, tablet 820, desktop 1280. No sideways page scroll.
- Mouse screens = compact (button 36, primary 40, input 40, chip 32).
  Touch (`pointer:coarse`) = 44px+ taps, inputs 16px+ (iPhone zoom).
- Phones < 600px: left menu becomes a bottom tab bar. Wide tables become one card per row.
- Top bar rule: `TopBar` title + one short fact, built-in Back, ONE dark action far right.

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

Guard: `npm run design:check` fails if a screen uses the `pulse` class, a pulsing `dot`, or a raw `infinite` animation outside spinners + skeletons.

## Do's and Don'ts

- Do use kit classes / components. Don't hand-make a menu, bar, button, chip, banner or `<select>`.
- Do add new tokens to `kit.css` first, then run `npm run kit:sync`, then update this file.
- Don't write raw hex, ms or cubic-bezier in screens or `globals.css`. `npm run design:check` fails if `globals.css` gains a hex colour or DESIGN.md stops matching kit.css.
- Don't name app classes after kit modifiers (`.ok`, `.on`, `.warn`).
- Do design + check phone, tablet AND desktop for every change.
- Do let every date filter pick any date or custom range, back and forward.
- Do check new or changed screens against the 20 UX laws above.
- Do check new or changed screens against the Polish rules (P1–P7) above.
