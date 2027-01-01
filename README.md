# Secrets

**Hides easter eggs in your app.** Tell your coding agent "hide something in my app". It reads what your app is, pitches five secrets that only make sense there, builds the ones you pick, and shows them working on video.

[![Someone tickles a brick wall. It sneezes itself open onto a funfair. Then a whole street sneezes, and a pigeon hits the camera](media/film.gif)](media/film.mp4)

**[Watch the whole film, with sound](media/film.mp4)** (80 seconds)

<!-- please do not tickle the README -->

## Four apps, four secrets

Real recordings. Click one to watch it in full quality.

### OpenCode: the AI is somebody typing really fast

**Find it:** while it's answering, click the moving blocks three times, fast.

[![The screen slides up. In a room underneath, someone is typing the answer by hand. They notice you and hide in a box marked AI](media/opencode.gif)](media/opencode.mp4)

### Ollama: 17 GB is heavier than it looks

**Find it:** while a model downloads, grab the end of the progress bar and pull.

[![A llama pulls a huge 17 GB weight. Eight more come to help, and they all get thrown across the app](media/ollama.gif)](media/ollama.mp4)

### Excalidraw: the boxes skip rope

**Find it:** draw two dots, like eyes, inside any box.

[![A box in a diagram wakes up, and its neighbours turn one of the arrows like a skipping rope](media/excalidraw.gif)](media/excalidraw.mp4)

### GoatCounter: a goat climbs your best day

**Find it:** hold the highest point of a chart.

[![The visitor chart grows into a mountain. A goat jumps to the top and screams MEEEH](media/goatcounter.gif)](media/goatcounter.mp4)

These are unofficial. They were made in private copies with made-up data, and nothing was sent to the people who make these apps. They didn't ask for them or approve them.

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
| `media/` | The film, videos and GIFs on this page. The skill doesn't need them |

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

The film is drawn in code. Lettering: [Jersey 15](https://fonts.google.com/specimen/Jersey+15) (SIL Open Font License). Instruments: [MuseScore_General](https://ftp.osuosl.org/pub/musescore/soundfont/MuseScore_General/) (MIT). Sound effects from freesound.org (CC0) by nettimato, PostProdDog, Maestro_Himself, Cultureshock007, HECKFRICKER, ZackSoundLab, ThunderQuads, Streety, xkeril, esperar, ES335-001 and Qvantor.

**The MIT licence doesn't cover the apps in `media/`.** Their names, logos and artwork belong to their owners.
