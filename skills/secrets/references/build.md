# Building a secret

## Websites

Copy `assets/web/secrets.js` and `assets/web/stage.js` (and `secrets.d.ts` for TypeScript) into the app's own source, for example `src/secrets/`. No package to install. The watcher loads with the page. The stage and each secret are separate files that load on the first find.

```js
// src/secrets/index.js
import { start } from "./secrets.js";

export const SECRETS_ON = true; // THE switch

start({
  on: SECRETS_ON,
  muted: () => settings.muted,              // the app's own mute setting, if it has one
  volume: () => settings.volume,            // 0 to 1, if it has one
  noGo: () => router.path === "/danger",    // extra off-limits screens
  secrets: [
    { id: "goat-solo", find: { by: "hold", on: ".logo", ms: 900 }, load: () => import("./goat-solo.js") },
  ],
});
```

| Find it by | `find` |
|---|---|
| Holding | `{ by: "hold", on: ".logo", ms: 900 }` |
| Quick taps | `{ by: "taps", on: ".logo", times: 7 }` |
| Typing a word outside text boxes | `{ by: "word", word: "moo" }` |
| Doing it 100 times | `{ by: "count", on: ".add", times: 100, keep: true }` (`keep` remembers between visits) |
| Dragging quickly from side to side | `{ by: "wiggle", on: ".titlebar", turns: 5 }` |
| Shaking the phone | `{ by: "shake" }` (Android only: iPhones would show a permission box, so it is skipped there) |
| Only at some hours | add `hours: [3, 4]` next to `find` |
| Anything else | `find: (go, { listen, signal }) => { ... go({ el }) }` |

Triggers with `on` also take `when: (event, el) => true`, to react to one bar of a canvas chart, or only in some state.

`listen` is passive and is removed by the switch. Always use it instead of `addEventListener`.

```js
// src/secrets/goat-solo.js
export default async function ({ root, el, calm, wait, move, thump, pluck, signal }) {
  // Draw inside root only. It sits above the app, ignores clicks and is removed at the end.
  // move(el, frames, ms)   like el.animate(), undone at the end, instant when calm
  // still(el, hold)        the version for calm: fades in, holds, fades out
  // loop((ms) => {...})    draws every frame until it returns false
  // thump(el, ms, strength) vibrates, or jolts el where there is no vibration
  // note(hz), pluck(hz)    a tone, a plucked string
  // noise({ hz, to, secs }) slap, step, whoosh
  // sample(url)            a sound file the app already ships
  // await wait(ms)         stops by itself on Escape or when the screen changes
}
```

- `calm` means reduced motion. Show the still version with `still`. Anything done with `move` is instant then.
- `max` (default 8000 ms) next to `find` is the hard stop. Aim for 2 to 6 seconds.
- Moving a piece of the app itself: only with `move` or `thump`, which leave no styles behind. Better: copy the piece into `root`. If your drawing covers part of the app, jolt both: `thump([appPart, root])`.
- On a canvas, draw things that don't change once and reuse the picture. No blur or shadow per frame, pixel ratio 2 at most.
- `sound()` is null when muted. No mute setting in the app? Keep it quiet and short, and only ever after the visitor's own touch.

### Where it must not run

Built-in guards read the address and look for password, card and dialog elements. Add `noGo` for what they can't recognise: read the router and the dialogs, and list them.

- **It never starts?** Set `debug: true` while building. The console then says which address or element stopped it.
- Some apps mark things as modal that are always open. Name exactly those in `allow: ".color-picker"`.
- The router keeps the page somewhere other than the address bar: pass `path: () => router.current`.
- Shared screens, live rooms, and anything that says something is broken or down count as off limits too.

### Triggers you write yourself

People will do the gesture for other reasons. Before you ship it, list three ordinary things that look the same and make sure they don't set it off. Two dots in a box are also an ö. Also make sure one find fires once, and that it doesn't fire for something that was already there when the page opened.

### How the app is built

- **No bundler:** serve the files as they are. If the server puts a version on files (`?v=3`), pass it on everywhere, or people get a new secret with an old stage: `stage: () => import("./stage.js?v=3")`, and the same in `load`.
- **Service worker or preload plugin:** many fetch every script in advance, which breaks "nothing extra loads". Look at the built list of files and leave the secrets out.
- **Switch on a server-made page:** let the template leave the script tag out when the switch is off.
- **Strict CSP:** set styles through `el.style` or `move`, not `<style>` tags or `style=""` in HTML strings.
- **Linter:** format the files its way, or put `/* eslint-disable */` on top if the project allows that.
- **Forbids JavaScript:** rename to `.ts` and move the types in.
- **Records sessions** (PostHog, FullStory, Hotjar...): pass their opt-out class in `layer`, for example `layer: "ph-no-capture"`, so a find isn't recorded as a picture.

iPhone websites can't vibrate. Libraries that fake it click a hidden iOS switch. That is undocumented and has come and gone between versions, so don't use it. `thump` moves the screen instead.

## Phone apps

Same rules, same order. Keep the switch, the watcher and the secrets in one folder.

**Flutter:** copy `assets/flutter/` into `lib/secrets/`. `switch.dart` is the switch, `watcher.dart` notices quick taps, `stage.dart` plays a `Secret` on a layer above the app and ends it by itself. No package needed. Wrap one widget:

```dart
Widget streakSecret({required Widget child}) => !secretsOn
    ? child
    : QuickTaps(times: 5, onFound: (c) => SecretStage.play(c, MySecret(), quiet: appIsMuted), child: child);
```

For sound, pass a `voice` that plays through the app's existing sound engine. Other platforms have no kit yet: write the same three parts.

- Use the platform's own haptics after a touch: Flutter `HapticFeedback`, React Native `Vibration` or the haptics library already in the project, Swift `UIImpactFeedbackGenerator`, Kotlin `performHapticFeedback`. Light or medium. These respect the phone's own setting.
- Reduced motion: Flutter `MediaQuery.disableAnimationsOf`, React Native `AccessibilityInfo.isReduceMotionEnabled`, Swift `accessibilityReduceMotion`, Android animator scale 0.
- Sound must follow the silent switch and the app's own mute. An iPhone doesn't tell apps whether the switch is on. It only mutes sessions of type `ambient` or `soloAmbient`. If the app uses `playback`, stay silent on iPhones and don't change the app's session. No sound is better than adding an audio package.
- Compiled code ships inside the app either way. "Nothing loads" here means no work, no image decode and no timers before the find.
- Don't add a permission.
