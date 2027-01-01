---
name: secrets
description: Hides playful easter eggs inside someone's app or website. Reads what the app is and how it talks, pitches 5 secrets that only make sense there, builds the ones the person picks, and shows them working on video. Use when someone says "hide something in my app", "add an easter egg", "add a secret", "surprise my users", "make my app fun", or asks to turn off, list or remove secrets already hidden this way.
license: MIT
---

# Secrets

Hide something in the person's app that a visitor finds by playing, feels, and screenshots.
Work in this order. Don't build before they pick.

## 1. Read the vibe

Read code, not just the README. Find out, with a file for each:

- **What it is for**, and the one thing people do in it all day. The best secrets live there.
- **Mascot, logo, name.** What does the name mean? What animal or object is in the logo? Open the image and look.
- **Colours, fonts, corners, line style.** The secret must look drawn by the same hand.
- **How it talks.** Read button labels, empty states, the changelog. Dry, warm, silly?
- **Website or phone app**, framework, how files are built and served, CSP.
- **Mute setting, reduced-motion handling, router**, and which screens are off limits.
- **Easter eggs already there.** Search for `easter`, `konami`, `secret`. Don't repeat one.
- **Licences and house rules.** Mascots, fonts and sounds often have a stricter licence than the code. Check before you reuse one. If this is someone else's open source project, read what it says about AI-written changes.
- **Test command.** Run it now and write down the result, so you know what was already broken.

## 2. Pitch 5

Two lines each, plain words, no code words:

```
1. **Name**
   Find it: hold the goat for a second.
   What happens: it plays your visitor chart as a guitar solo and the page jolts on each strum.
```

Then ask which ones to build and stop. If they already said "you pick" or "just do it", build your top one or two and say why.

Every pitch must pass all of these. Throw out and replace the ones that don't:

- **Swap test.** Would it still make sense in a different app? Then it's not a secret, it's a sticker. Use this app's own things: its data on screen, its shapes, its name, its daily action.
- **Found by playing.** Hold, shake, tap 7 times, type a word, draw something, drag along something, come back at 3 am, do it 100 times. Never a settings toggle or a secret URL.
- **Felt.** Something moves, sounds or vibrates. A message box is not a secret.
- **Short.** 2 to 6 seconds, 8 at the very most, then the app is exactly as it was.
- **Worth a screenshot.** Name the one frame people will send to a friend. If you can't, it's weak.
- **Five different ideas.** Different ways to find, different payoffs.

Banned: Konami code, confetti, fireworks, emoji rain, Matrix rain, a hidden "made by" page, flipping the page upside down, a fake crash, fake virus or fake error, jump scares.

## 3. Build the picked ones

Read `references/build.md` first. It has the web kit, the phone rules and the recipe for each trigger.

Rules that are never bent, even if asked nicely. Offer another idea instead:

- **Never on** login, payment, delete, health, error or legal screens, or over an open dialog.
- **Never change, save, send or hide the person's data.** Draw on a layer above the app. Reading what is on screen is fine.
- **Never look like a bug or a hack.** No glitching, no fake errors, no broken layout.
- **One switch** turns every secret off: no listeners, no files, nothing stored.
- **One private file** lists them all, `SECRETS.private.md`, never served or shipped. If the repo is public, tell the owner that committing it spoils the secrets, and let them choose.
- **Nothing extra loads** until a secret is found. No new dependency for one joke.
- **No tracking**, not even a count of how many people found it.
- **Reduced motion:** a still version, not nothing. Fade in, hold, fade out.
- **Muted:** no sound, and the secret still works. Follow the app's volume too.
- **No flashing** more than 3 times a second.
- **Vibration:** pulses of 40 ms or less, only after a touch. If the device can't, use movement or sound, and never say it vibrated.

Make it good. This is most of the work:

- Draw it in the app's own style. If there's a mascot, use its real artwork and move its parts, rather than drawing a new creature.
- Make the thing they touched the star. The best ones start from the exact chart, window or drawing under their finger, with their real numbers in it.
- Give it a start, a peak and an exit. Things squash before they jump and settle after they land.
- Sound, movement and vibration hit on the same frame.
- Big enough to read in a phone screenshot.
- Look at real frames. Record it, pull a frame every half second, and open them. Fix what looks cheap, then look again. Expect several rounds.

## 4. Show it and prove it

1. Record a video of the real app being used the way a visitor would find the secret. `scripts/film.mjs` does this for websites, with sound.
2. Run the app's own tests again and compare with the first run.
3. Flip the switch off and do the same gesture. Prove that nothing is attached, nothing is fetched, nothing is drawn and nothing is stored.
4. Try reduced motion, muted, and one off-limits screen.
5. Fill in `SECRETS.private.md`.

Report what failed or wasn't checked first. Then the video, how to find it, and where the switch is.
Show one secret at a time and ask one question: love or nah?
Vibration can't be seen in a video or tested without a real phone, so say "not tested on a phone" unless it was.
Never publish, post or push anything without a yes.
