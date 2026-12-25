# String Tuner

**[Live Demo](https://andrianleah.github.io/String-Tuner/)**

![String Tuner on a phone: a string too low, a string in tune, every string in tune](docs/screenshots/phones.webp)

A chromatic instrument tuner that runs in the browser and on Android. It listens to your microphone in real time, detects the pitch of the note you're playing, and tells you how many cents sharp or flat you are from the target string.

## Features

- Pitch detection built for tuning strings: accurate to a fraction of a cent (pedal tuners are rated ±1 cent), in tune within ±3 cents, and not thrown off by the string you tuned before still ringing
- Multiple instrument categories: guitar, bass, ukulele, and violin — each with tailored signal-processing parameters
- Preset tunings (Standard, Drop D, Half Step Down, Open tunings, scordatura variants, and more)
- Reference pitch calibration, as on a pedal tuner: A4 from 436 to 445 Hz in 1 Hz steps (440 by default), and every string's target follows it
- Any string, in any order: pluck one and the tuner knows which it is, even while others are still ringing; tap a string to lock it, and only that one is read, its harmonic at the 12th fret included
- A string is confirmed only once its pitch has settled: a hard pluck starts sharp and falls, and one that would end flat is not passed on its way down
- Visual stability ring (fills as pitch holds steady) and cents needle with opacity tied to signal confidence
- Per-string tuned status — confirmed strings turn green with a check, and lose it if they are played again and stay out of tune
- Says what is wrong with the microphone, and what to do about it, in your language
- Works without a connection after the first visit, and keeps the screen on while listening
- Supports flat note display (e.g. Eb instead of D#)
- Liquid Glass interface in dark and light themes, with a layout for phones (portrait and landscape), tablets and desktop
- Accessible: 44 pt touch targets, full keyboard use, states shown with icons and words as well as colour, and support for Reduce Motion, Reduce Transparency and Increase Contrast
- English, Italian, and Chinese (Simplified) UI languages
- Installable as a web app, and packaged as a native Android app via Capacitor

## Screenshots

<table>
  <tr>
    <td colspan="2"><img src="public/screenshots/desktop-dark.webp" alt="Desktop, dark theme: the ring on the left, the strings, the meter and Stop on the right"></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/desktop-light.webp" alt="Desktop, light theme: the A string 30 cents low, with Tune up"></td>
    <td width="50%"><img src="docs/screenshots/desktop-dark-tunings.webp" alt="Desktop: the list of tunings as a dialog, in two columns"></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/phone-landscape-dark.webp" alt="Phone in landscape: controls on the left, the ring on the right"></td>
    <td width="50%" rowspan="2"><img src="docs/screenshots/tablet-light.webp" alt="Tablet in portrait, light theme: the tuner on a card"></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/sheets.webp" alt="Phone: the tunings sheet and the settings sheet"></td>
  </tr>
</table>

The pictures are taken from the running app. [`scripts/screenshots`](scripts/screenshots/README.md) makes them again (so far, the two sheets).

## Tech Stack

- [Vue 3](https://vuejs.org/) + TypeScript
- [Vite](https://vitejs.dev/)
- [Capacitor](https://capacitorjs.com/) for Android packaging
- [vue-i18n](https://vue-i18n.intlify.dev/) for localisation
- [Nunito](https://fonts.google.com/specimen/Nunito) (SIL Open Font License), bundled with the app
- [Vitest](https://vitest.dev/) and [ESLint](https://eslint.org/), run on every pull request

## Design

The interface is a small design system in [`src/ui`](src/ui/README.md):

- **Tokens:** colours for both themes, spacing, radii, type and effects.
- **Materials:** the glass and thin materials, as classes.
- **Components:** buttons, segmented controls, sheets, list rows and the rest.

The screens in `src/components` are built only from these pieces.

The source designs are in [`mockup/`](mockup/README.md):

- **FigCraft file:** the screens for every size, in both themes.
- **Background:** the "strings in resonance" artwork.
- **Tokens:** the exported design variables.
- **Foundations boards:** colours, spacing, type and control states.

The large files are stored with [Git LFS](https://git-lfs.com/). Run `git lfs install` once, then `git lfs pull` to download them after cloning.

## Signal Processing Architecture

A new note says which string is being tuned; from then on every stage is aimed at that string.

| Layer | Where | Rate | Responsibility |
|---|---|---|---|
| Capture | `useAudioCapture` | ~60fps (16ms) | Microphone, low-pass filter, noise gate, deliver `AudioFrame` |
| Pluck finder | `src/tuner/pluck.ts` | per frame | Which note has just started, whatever is still ringing |
| Detector | `src/tuner/detector.ts` | per frame | Pitch of the string to a fraction of a cent, its clarity, its share of the sound |
| Engine | `src/tuner/engine.ts` | per frame | Which string, reading, needle, in tune, confirm |
| Presentation | `useTuner` | ~30fps (33ms) | Write Vue reactive refs, update needle/ring/hint |

### Capture (useAudioCapture)

1. **Raw microphone** — echo cancellation, noise suppression and automatic gain are turned off. They are tuned for speech: they fade out a sustained note as if it were noise and keep changing the level.
2. **Low-pass filter** — a Butterworth biquad in our own code (`src/tuner/filter.ts`), so that it can move to another string without a click, at 3× the string (280–2000 Hz): the fundamental and the first harmonics pass, the upper harmonics that mislead period detection are damped.
3. **Noise gate** — a frame is analysed only above −60 dBFS and 6 dB above the room's own noise level, which the gate keeps learning from the unpitched frames.

### Pluck finder (per frame)

- **What is new** — the spectrum of the last 50 ms, minus the loudest each frequency has been in the last second or so. A string that rings on, or beats against another, was louder before and leaves nothing.
- **Its pitch** — the period of that fresh sound. A pitch must have energy of its own, at itself or its octave and among its odd harmonics, or it is a multiple of the real period.
- **A new note** — clearly pitched, and a good part of the whole sound, or most of what sounds at that note's own harmonics (a soft note under a loud one). Two frames must agree before it is told. With other strings ringing, the detector then waits until its window holds the new note only.

### Detector (per frame)

4. **Decimation** — the filtered input is averaged down to a rate that still gives ≥ 64 samples per period, so a 31 Hz bass B costs as little as a violin E.
5. **Coarse pitch: McLeod Pitch Method** — the normalised square difference function of a 60 ms (at least 4 periods) span, the same span at every lag, up to a fifth below the string, in double precision through one FFT pair; the first key maximum ≥ 0.9 of the highest, refined by parabolic interpolation.
6. **Fine pitch: phase measurement** — as a strobe tuner does: the phase advance of the fundamental and of the 2nd harmonic between two Hann-windowed frames of 12 periods. A period method reads a blend of everything that rings (with the previous string still sounding, the new one several cents flat); in these narrow bands a string a third or a fourth away hardly counts. Only this fine pitch is ever shown: in the first moments of a note, before both frames hold it, there is no reading at all.
7. **Fundamental share** — how much of the sound is at the pitch and its octave. B3 and E4 ringing together repeat at the period of E2 with no E2 in them: that phantom has none.
8. **Harmonic spread** — the cents between the pitch the fundamental gives and the one the 2nd harmonic gives: within a cent for a string read cleanly, wide when noise in the bands pulls each its own way.

### Engine (per frame)

- **Which string** — the one nearest to the note that has just started, or the locked one. Of two strings with the same note, the one still to tune. A pitch that jumps by more than 150¢ with no new note is another string still ringing, and is ignored.
- **Close neighbours** — two strings a tone apart (G and A of a ukulele, G and A in DADGAD) ringing together pull each other's pitch by up to half a semitone, and each harmonic by its own amount. For 5 s after one of them is played, a reading of the other counts only when its harmonics agree within 3 cents: until then the string is shown without advice.

9. **Clarity gate** — 0.85 to start a reading, 0.75 to carry one on through the tail of the note (violin: 0.80 / 0.70). Another string ringing as loud lowers the clarity of the whole sound without spoiling the narrow-band pitch, so a frame down to 0.55 still counts when its harmonics agree within a cent.
10. **Range** — up to a fifth either way reads as this string (direction to turn); a pitch an octave up (±300¢) is its 2nd harmonic. Anything else, or a phantom, is ignored. A harmonic played at the 12th fret is a new note an octave up: it is read as the string only when that string is locked, because the same pitch can also be another string, tuned a tone down.
11. **Median of 5 readings** — a single wrong frame never shows.
12. **Needle smoothing** — 60 ms when steady, 25 ms while the pitch moves (a peg being turned); slower for readings whose harmonics disagree (noise).
13. **In tune** — within ±3 cents after at least 3 readings, staying in until ±4 cents (no flicker at the edge); confirmed after a hold time in tune. While the pitch is falling so fast that it would end below the tolerance (`src/tuner/settle.ts`), that time runs backwards.
14. **Latch-and-fade** — the reading stays 500 ms after the sound stops; the needle stays where it was.

### Per-instrument configuration

| Instrument | Hold time in tune | Clarity to start | Clarity to carry on |
|---|---|---|---|
| Guitar | 1000ms | 0.85 | 0.75 |
| Bass | 1200ms | 0.85 | 0.75 |
| Ukulele | 700ms | 0.85 | 0.75 |
| Violin | 600ms | 0.80 | 0.70 |

### Measured on the virtual instrument (`npm test`)

| Measurement | Result |
|---|---|
| Error on a held note | < 0.03 cent on guitar; < 0.2 cent in a noisy room (< 0.5 on ukulele) |
| First reading after a pluck | 80–220 ms on guitar, already within half a cent; 0.15–0.36 s on bass |
| Needle behind a peg being turned | 130–220 ms |
| String recognised while any other rings | all 66 pairs of strings (guitar, ukulele, bass, violin), in tune and 40 cents flat, equally loud, 1.2 s apart |
| Told to turn the peg of a string in tune, 0.3 to 0.8 s after any other | never, equally loud or a third softer (guitar, DADGAD, ukulele, bass) |
| Six guitar strings, one pluck each, in any order | under 10 s |
| Plucked hard, ending 5 to 8 cents flat | never confirmed on the way down |
| Previous string ringing 6 dB down | < 1 cent of error (a period method alone: 15–22 cents) |

