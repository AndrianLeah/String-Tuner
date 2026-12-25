# String Tuner, first competitive version: design

2026-12-25. Status: **waiting for Andrian's approval**. No app code has changed.

Drawings: [`mockup/string-tuner.figcraft`](../../../mockup/string-tuner.figcraft) (pages: Foundations, Components, Screens · Dark, Screens · Light, States).

## Why

Andrian wants a tuner that can compete with the ones on the market in experience, features and accuracy. The Liquid Glass look goes: they want something functional and practical.

What the comparison found:

- **The weak point.** The app waits for one string and reads any note within a fifth as that string. Pluck the wrong one and it gives wrong advice, in 17 of 30 cases on a standard guitar. Following it can snap a string.
- **The opening.** We found no independent accuracy test of any phone tuner. Publishing ours would stand out.

## Goals

1. Pluck any string, in any order: the app knows which one it is. Tap a string to lock it.
2. It opens offline, keeps the screen on while listening, and explains every microphone problem in the user's language.
3. Its accuracy is measured on real sounds and published, good or bad.
4. A chromatic mode: any note, any instrument.
5. One look built for tuning: readable at arm's length, controls near the thumb.

**Not in this version:** creating tunings, reference tones, strobe view, more instruments, A4 outside 436–445 Hz, the Android release.

**Never:** ads, accounts, tracking, sound leaving the device, a paid feature.

## What stays as it is

- The pitch engine and its limits: in tune within ±3 cents, out again past ±4, and the hold time of each instrument (0.6 to 1.2 s).
- The 31 tunings, saved custom tunings (listed, with delete), search, three languages, A4 436–445 Hz.
- The first launch follows the device's light or dark theme; Settings changes it.
- When every string is tuned, the message shows for 2 seconds and the app stops by itself.
- Storage keys and formats: nobody loses their settings.

## How it works

### Finding the string

- The plucked note belongs to the **nearest string of the tuning**. The panel, the reading and the string keys all move to it.
- A string more than half way to its neighbour is taken for the neighbour. Locking it solves that.
- A string that only rings along must not take over from the plucked one.
- A tuned string can be plucked again: it is read again. It keeps its green lamp unless the new reading settles out of tune.
- After a string is confirmed the app keeps listening for any string. It no longer moves to "the next one".
- **Tap a string** to lock it: a lock replaces its lamp, and only that string is read until it is tapped again or another one is tapped. Confirming it does not unlock it.
- Changing the tuning, or stopping, removes the lock.

### Chromatic mode

- The first row of the tunings list, for every instrument. It is remembered like any tuning.
- It shows the nearest of the 12 notes, with sharps, from the A4 in Settings.
- The five keys show the nearest note and its neighbours. They are not buttons: there is nothing to lock.
- Holding a note confirms it. There is no "all in tune".
- Range: at least from B0 (31 Hz) to E6 (1319 Hz).

### Microphone problems

Each has its own message, the crossed-out microphone and **Try again**: blocked in the browser, blocked in the Android app, no microphone, microphone busy. Any other failure says "The microphone did not start". The browser's own error text is never shown.

### Offline and screen

- After the first visit the web app opens with no connection. A new version is fetched in the background and used at the next opening, never in the middle of a tuning.
- The screen stays on only while listening, on the web and on Android. Where the device refuses, tuning goes on as usual.

## The look

A **panel of 37 × 50 small lamps** shows the note and the pitch, like a stage pedal.

- **Note:** own lamp letters, 21 × 33. The octave is dimmer, at the right.
- **Pitch bar:** the needle moves between lamps by changing their brightness. White brackets mark the target. Arrows run from the needle to the target. While the note holds, green fills outwards from the centre.
- **Weak signal:** the needle dims, as today.
- **Below the panel:** what to do and how many cents off, then the string number and the frequency, then the strings, then tuning, Start or Stop, and settings.
- **One meaning per colour:** orange is off pitch, green is in tune, white is everything else. Colour is never alone: there is always an arrow, a sign or a word.
- **Movement:** a new note lights up from the bottom in 0.3 s; the arrows run to the target 1.3 times a second; a confirmed string sends one green wave across the panel in 0.9 s; at rest, the sound around the tuning fork comes and goes slowly. With reduced motion on, all of this stays still.
- **Font:** Onest (open licence, OFL) instead of Nunito. Chinese uses the device's font. ♯ and ♭ on the keys are icons, because Onest does not have them.
- **Sizes:** phone from 360 px wide, phone sideways, tablet both ways, computer. When wide, the panel is on the left and the rest on the right; tunings and settings open as a window on a computer.
- **Contrast:** text is at least 4.5:1 in both themes, lit lamps and symbols at least 3:1 (calculated from the colours).

Exact lamp patterns: `mockup/build/panel.py`. Colours, sizes and text styles: the variables and styles in the FigCraft file.

### What changes from today, beyond the look

| Today | New |
|---|---|
| Thinnest string on the left | Thickest on the left, as in the tuning's name (E A D G B E) |
| The string keys show the octave | The octave is on the panel |
| Tuning and settings at the top | At the bottom, near the thumb |
| Moves to the next string by itself | Waits for any string |
| Tapping a string chooses it | Tapping locks it; tapping again unlocks it |
| "Permission denied", in English | A message that says what to do, translated |

### New texts

| English | Italian |
|---|---|
| Ready to tune | Pronto per accordare |
| Guitar, 6 strings | Chitarra, 6 corde |
| Pluck a string | Pizzica una corda |
| Any string, in any order | Una qualsiasi, in qualsiasi ordine |
| In tune | Accordata |
| Pluck string 4 | Pizzica la corda 4 |
| Locked. Tap D to unlock | Bloccata. Tocca D per sbloccarla |
| String 4, locked | Corda 4, bloccata |
| Chromatic / Any note, any instrument | Cromatico / Qualsiasi nota, qualsiasi strumento |
| Nearest note | Nota più vicina |
| Allow the microphone / Your device is asking for permission. The sound never leaves it. | Consenti il microfono / Il dispositivo chiede il permesso. Il suono non esce mai da qui. |
| The microphone is blocked / Tap the icon next to the web address, allow the microphone for this site, then try again. | Il microfono è bloccato / Tocca l'icona accanto all'indirizzo, consenti il microfono per questo sito, poi riprova. |
| (Android) Open the phone's settings, allow the microphone for String Tuner, then come back here. | Apri le impostazioni del telefono, consenti il microfono a String Tuner, poi torna qui. |
| No microphone found / Connect a microphone or a headset with one, then try again. | Nessun microfono trovato / Collega un microfono o delle cuffie che ne abbiano uno, poi riprova. |
| The microphone is busy / Another app is using it. Close that app, then try again. | Il microfono è occupato / Lo sta usando un'altra app. Chiudila, poi riprova. |
| The microphone did not start | Il microfono non si è avviato |
| Try again | Riprova |

In chromatic mode "In tune" is "Accordato" in Italian. The Chinese texts are written with the code.

## Proving the accuracy

1. **Automatic tests on real recordings.** Free sets (University of Iowa, TinySOL) shifted by known cents, run on every change. Before each download: check the licence, then ask Andrian with name, source and size.
2. **Known tones through a speaker into real phones**, from −5 to +5 cents, with GuitarTuna, BOSS Tuner and Simply Tune on the same phone.
3. **Real instruments next to a pedal or clip-on tuner**, in a quiet room and in a noisy one.

The method and every result go in `docs/accuracy.md`, linked from the README. Parts 2 and 3 need Andrian's instruments, phones and tuner. Until they are done, no text claims an accuracy on real instruments.

## Approaches considered

**Look.** Liquid Glass (today): not suited to the job, for Andrian. A, a view of the strings, and C, a gauge: ugly, for Andrian. B1, a beam of light, and B3, a full-screen colour: not picked. **B2, the lamps: chosen by Andrian.**

**Finding the string.** A switch between automatic and manual, as some rivals have: one more thing to understand, and the wrong mode gives wrong advice. **Always automatic, tap to lock: approved by Andrian**, nothing to set up.

**Chromatic.** A tab or a button on the main screen: always in the way for a mode used now and then. **A row in the tunings list: proposed here**, it is where people already choose what to tune to.

## How we know it is done

- On the virtual instruments, all the wrong-string cases of guitar, ukulele, bass and violin show the right string and no wrong advice.
- Six guitar strings already in tune still take 10 s or less (9.2 s today). Accuracy on synthetic sounds is no worse than today.
- With the network off, a site visited once opens and tunes.
- Every screen in the file matches the app, in both themes and at every size, in the three languages.
- The whole test suite, the type check, the lint and the build pass.
- First load stays under 200 KB (150 KB today).

## Calls made here, open to correction

- Confirming a locked string leaves it locked.
- Chromatic is the first row of the tunings list, and always writes sharps.
- The new version of the site is used at the next opening, with no message.
- 200 KB as the limit for the first load.

## Left to the builder

How the panel is drawn (one canvas is the likely choice, with the reading as text for screen readers), how the plucked string is told from the ones ringing along, how the offline files are kept, and the order of the steps. Each step must be reviewable by itself. Nothing is merged, and so nothing goes live, without Andrian's OK.

## After it ships

- The Liquid Glass file, its background and `mockup/build` are removed, and `mockup/tokens` is exported again.
- The README's text and screenshots are redone.
- The landing page shows the app too, in another repository: tell Andrian it needs new pictures.
