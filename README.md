# Secrets

**Hides easter eggs in your app.** Tell your coding agent "hide something in my app". It reads what your app is, pitches five secrets that only make sense there, builds the ones you pick, and shows them working on video.

<!-- please do not tickle the README -->

## Use it

1. Copy the folder `skills/secrets` into `.claude/skills/` in your project. With another coding agent, tell it to read `skills/secrets/SKILL.md`.
2. Say **"hide something in my app"**.
3. Pick from the five ideas, or say "you pick".

To stop: "turn off the secrets".

## What it promises

- **Never on** login, payment, delete, health, error or legal screens. Never changes anyone's data.
- **One switch** turns every secret off. One private file lists them all, so you're never surprised.
- **Nothing extra loads** until someone finds a secret. No tracking.
- **Respects** reduced motion and mute. Vibrates only on phones that can, and only after a touch.

## What is in it

| | |
|---|---|
| `skills/secrets/SKILL.md` | The guide the agent follows |
| `skills/secrets/references/build.md` | How to build for websites and phone apps |
| `skills/secrets/assets/web/` | Small kit for websites: finds the gesture, draws, plays sound, cleans up |
| `skills/secrets/assets/flutter/` | The same for Flutter apps |
| `skills/secrets/scripts/film.mjs` | Films a secret in a real browser, with sound |

## Not checked

- No secret has been felt or heard on a real phone. Vibration was only recorded in tests.
- Safari and Firefox. Everything ran in Chromium.
- There is no kit for React Native, Swift or Kotlin, only advice.

## Tests

```
npm test                                     # websites and filming: needs Playwright and ffmpeg
cd test/flutter && flutter test              # phone kit: needs Flutter
```

## Credits

MIT. Shake maths from [shake.js](https://github.com/alexgibson/shake.js) by Alex Gibson (MIT). The plucked string is the Karplus-Strong method. Everything else was written for this skill.
