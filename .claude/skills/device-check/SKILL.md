---
name: device-check
description: >-
  Before building or debugging anything on a real device or outside account
  (iPhone/Android app, TestFlight, Tap to Pay, PS10 printer, Stripe reader,
  Twilio texts, Apple/Stripe/Vercel settings), ask Oliver the setup questions
  first in one short list. Use when the user says "test on my phone", "it
  doesn't work on the iPad", "Tap to Pay error", "text didn't arrive", sends a
  device photo, or "/device-check".
---

# device-check

Why: Nov 25, several PRs were wasted fixing Tap to Pay errors whose real cause
was the wrong build (TestFlight has no Tap to Pay). Ask first, code second.

## 1. Check what you can yourself (quietly)
- Latest Actions runs for the app: `ios.yml`, `testflight.yml`, Terminal app
  (Android) → version + date + green?
- Vercel env for the feature (names only, never values).
- CLAUDE.md line for this device/feature (known limits: PS10 can't Tap to Pay,
  iPhone web can't Bluetooth print, Duo needs Xcode 27.1+ build, etc.).

## 2. Ask in ONE message (only what you couldn't check)
```
Before I touch code, quick check:
1. Which app/build is on the device? (TestFlight / dev build / browser + version)
2. Device + OS? (iPhone model + iOS, PS10, iPad…)
3. Signed in as? Which salon?
4. Outside setup done? (<the one that matters: Apple capability, Stripe reader
   paired, Twilio number, Vercel env…>)
5. Screenshot or exact words of the error?
```
- Wait for answers. Then one cheap test that proves the cause, then the fix.
- Never more than one speculative fix PR.
