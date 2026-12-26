# String Tuner

**[Live Demo](https://andrianleah.github.io/String-Tuner/)**

![String Tuner on a phone: a string too low, a string in tune, every string in tune](docs/screenshots/phones.webp)

A tuner for guitar, bass, ukulele and violin that runs in the browser and on Android. It hears which string you pluck and shows, on a panel of lamps, which way to turn the peg and by how much.

## Features

**Tuning**

- **Any string, in any order.** Pluck one and the tuner knows which it is, even while others are still ringing. Tap a string to lock it: only that one is read, its harmonic at the 12th fret included.
- **Exact.** Pitch to a fraction of a cent (pedal tuners are rated ±1 cent). In tune within ±1, ±3 or ±5 cents: you choose.
- **No false green.** A hard pluck starts sharp and falls; a string is confirmed only once its pitch has settled.
- **Three views:** needle, strobe and a graph of the last seconds.
- **Reference tones.** With the tuner stopped, tap a string to hear it.
- **Chromatic**, for any note.

**Tunings**

- 31 ready ones for guitar, ukulele, bass and violin, with a search.
- **Your own:** up to 8 strings, each to the note or to the cent. Share one with a link.
- Capo, and A4 from 400 to 480 Hz: every target follows.

**Everything else**

- 15 languages: English, Italian, Spanish, Portuguese (Brazil), French, German, Dutch, Polish, Turkish, Russian, Ukrainian, Japanese, Korean, Chinese (Simplified and Traditional). Notes as C D E or Do Re Mi.
- Works without a connection after the first visit, and keeps the screen on while listening.
- Says what is wrong with the microphone and what to do about it.
- Dark and light themes, on phones (upright or sideways), tablets and computers.
- Accessible: keys at least 48 px high, full keyboard use, spoken by screen readers, never colour alone, still when the device asks for less motion.
- No ads, no account, no tracking. The sound never leaves the device.
- Installs as a web app; packaged for Android with Capacitor.

## Screenshots

<table>
  <tr>
    <td colspan="2"><img src="docs/screenshots/panels.webp" alt="Three phones: the strobe in the dark theme, the graph in the light theme, and the screen before starting"></td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/screenshots/sheets.webp" alt="Three phones: the list of tunings, the editor of one's own tuning, and the settings"></td>
  </tr>
  <tr>
    <td width="50%"><img src="public/screenshots/desktop-dark.webp" alt="Computer, dark theme: the A string in tune, the panel on the left"></td>
    <td width="50%"><img src="docs/screenshots/desktop-light.webp" alt="Computer, light theme: the A string 28 cents low, with Tune up"></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/desktop-dark-tunings.webp" alt="Computer: the list of tunings in two columns"></td>
    <td width="50%" rowspan="2"><img src="docs/screenshots/tablet-light.webp" alt="Tablet held upright, light theme"></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/phone-landscape-dark.webp" alt="Phone on its side: the panel on the left, the words and keys on the right"></td>
  </tr>
</table>

The pictures are taken from the running app; [`scripts/screenshots`](scripts/screenshots/README.md) makes them again.

## Tech Stack

- [Vue 3](https://vuejs.org/) + TypeScript
- [Vite](https://vitejs.dev/)
- [Capacitor](https://capacitorjs.com/) for Android packaging
- [vue-i18n](https://vue-i18n.intlify.dev/) for the languages
- [Onest](https://fonts.google.com/specimen/Onest) (SIL Open Font License), bundled with the app
- [Vitest](https://vitest.dev/) and [ESLint](https://eslint.org/), run on every pull request, with a limit on what the first visit downloads (`npm run size`)

## Design

The app looks like a stage pedal: a panel of small lamps shows the note and how far it is.

- **The panel** is in [`src/panel`](src/panel): which lamps are lit for each state, how they light and fade, and how they are painted.
- **The keys and controls** are a small design system in [`src/ui`](src/ui/README.md). The screens in `src/components` are built only from these pieces.
- **The source designs** are in [`mockup/`](mockup/README.md): the FigCraft file with every screen in both themes, and the VectorCraft drawing of the app's icon. The large files are stored with [Git LFS](https://git-lfs.com/): run `git lfs install` once, then `git lfs pull` after cloning.

## Signal Processing Architecture

A new note says which string is being tuned; from then on every stage is aimed at that string.

| Layer | Where | Rate | Responsibility |
|---|---|---|---|
| Capture | `useAudioCapture` | ~60fps (16ms) | Microphone, low-pass filter, noise gate, deliver `AudioFrame` |
| Pluck finder | `src/tuner/pluck.ts` | per frame | Which note has just started, whatever is still ringing |
| Detector | `src/tuner/detector.ts` | per frame | Pitch of the string to a fraction of a cent, its clarity, its share of the sound |
| Engine | `src/tuner/engine.ts` | per frame | Which string, reading, needle, in tune, confirm |
| Presentation | `useTuner` | ~30fps (33ms) | What the screen shows: the note, the advice, the cents |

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
13. **In tune** — within the tolerance (±3 cents unless changed) after at least 3 readings, staying in until one cent past it (no flicker at the edge); confirmed after a hold time in tune. While the pitch is falling so fast that it would end below the tolerance (`src/tuner/settle.ts`), that time runs backwards.
14. **Latch-and-fade** — the reading stays 500 ms after the sound stops; the needle stays where it was.

### Per-instrument configuration

| Instrument | Hold time in tune | Clarity to start | Clarity to carry on |
|---|---|---|---|
| Guitar | 1000ms | 0.85 | 0.75 |
| Bass | 1200ms | 0.85 | 0.75 |
| Ukulele | 700ms | 0.85 | 0.75 |
| Violin | 600ms | 0.80 | 0.70 |

### Measured on the virtual instrument (`npm test`)

These are synthetic strings, modelled on real ones. Recordings of a real guitar are the next step.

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

