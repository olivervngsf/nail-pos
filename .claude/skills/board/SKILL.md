---
name: board
description: >-
  Make a design board the way Oliver picks designs: 3–4 named variations
  (A–D) of one flow on phone + tablet + desktop, built from the Nail POS kit,
  with annotated spec frames, published as an artifact and listed in the Hub
  Design tab + Build Tracker. Use when the user says "design", "board",
  "variations", "mock up", "show me options", or "/board".
argument-hint: "<flow or screen>"
---

# board

One flow = one board. Oliver picks (often a mix like "A + C"), then we build.

## Make
1. Read `DESIGN.md` (repo root: tokens + do's/don'ts) and what exists: CLAUDE.md line, current screen (screenshot via `/show`),
   PRD/V1 scope. Don't invent flows outside V1.
2. Source in `design/<flow>/`, using `design/kit/kit.css` (one look, Inter).
   Never hand-make menus/bars/buttons/chips. Real menu names + prices (Cosmo Nails).
3. 3–4 variations A–D, each with a one-line "why pick this". Each shows
   phone 390 · tablet · desktop, EN text (VI switch noted), offline/saving state,
   error state, and which role sees it.
4. Annotated spec frames on later pages (`annot.css`: orange numbered pins just
   left of the target, never on text; Hide/Show notes). Clean clickable screens
   on page 1 "Overview".
5. Publish with the Artifact tool. Back link "← Back to Nail POS Hub".

## After
- Add the link to the Hub Design tab + a Build Tracker row.
- If it changes a screen on Main Screens: run `design/kit/sync_main.py`, republish,
  bump "Last synced".
- Ask ONE question: "Which one — A, B, C, D, or a mix?"
- When picked: write the pick + link into CLAUDE.md line for that feature.
