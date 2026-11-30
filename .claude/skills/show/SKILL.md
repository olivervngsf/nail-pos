---
name: show
description: >-
  Show Oliver the result: screenshots on phone 390, tablet 820 and desktop 1280
  plus a short clip (<10 s) of the main job, sent with SendUserFile. Screen work
  isn't done until he has seen it. Use after any UI change, or when the user
  says "/show", "show me", "screenshot", "what does it look like".
argument-hint: "<route> [route…]"
---

# show

Routes: `$ARGUMENTS` (blank = the screens changed on this branch).

1. `npm run build`, kill old `next-server` on 3100, `npx next start -p 3100`
   in background (test copy = sample data, no env needed).
2. Playwright script in the scratchpad (not the repo):
   - viewports 390×844, 820×1180, 1280×800; `deviceScaleFactor: 2`.
   - each route: wait for no `aria-busy`, full-page screenshot →
     `<scratchpad>/show/<route>-<phone|tablet|desktop>.png`.
   - one clip of the main job (open → act → result), `recordVideo`, < 10 s,
     desktop or phone, whichever matters; convert to GIF if ffmpeg is there.
3. Look at every image yourself first. Broken, cut off, overlap, sideways
   scroll → fix before sending.
4. SendUserFile all images + clip, `status: normal`, caption = one line per
   device ("Phone: …", "Tablet: …", "Desktop: …").
5. Reply: bullets of what changed + which devices checked. No code talk.
