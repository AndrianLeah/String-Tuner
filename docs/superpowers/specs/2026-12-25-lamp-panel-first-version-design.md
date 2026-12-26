# String Tuner, first competitive version: design

2026-12-25. Status: **approved by Andrian**: screens and features, then the icons, the app icon and the animations they asked for. No app code has changed.

Drawings: [`mockup/string-tuner.figcraft`](../../../mockup/string-tuner.figcraft) (pages: Foundations, Components, Screens · Dark, Screens · Light, States). App icon: [`mockup/app-icon.vectorcraft`](../../../mockup/app-icon.vectorcraft). Animations: `mockup/build/motion.src.html`, a page that plays them.

## Why

Andrian wants a tuner that can compete with the ones on the market in experience, features and accuracy. The Liquid Glass look goes: they want something functional and practical.

What the comparison found:

- **The weak point.** The app waits for one string and reads any note within a fifth as that string. Pluck the wrong one and it gives wrong advice, in 17 of 30 cases on a standard guitar. Following it can snap a string.
- **The opening.** We found no independent accuracy test of any phone tuner. Publishing ours would stand out.
- **What others charge for.** Own tunings, a wider A4, a strobe and fine adjustment per string are paid, or need a sign-up, in at least one of GuitarTuna, Fender Tune and iStroboSoft. Here they are free.

Andrian then asked for more than today's features: own tunings and "other things premium tuners have".

A test on the virtual guitar found a second weak point: **the green light can be wrong.** A hard pluck starts sharp and falls. In all 5 test cases a string that settles 5 or 8 cents flat was confirmed while it was still falling. How far a real string falls was assumed, not measured.

## Goals

1. Pluck any string, in any order: the app knows which one it is. Tap a string to lock it.
2. It opens offline, keeps the screen on while listening, and explains every microphone problem in the user's language.
3. Its accuracy is measured on real sounds and published, good or bad.
4. A chromatic mode.
5. Own tunings, down to the cent, and the tools paid tuners have: reference tones, strobe, graph, tolerance, wide A4, capo.
6. A string is confirmed only once its pitch has settled.
7. One look built for tuning: readable at arm's length, controls near the thumb.

**Not in this version:** new instruments (see the rule below), 12-string guitar, historical temperaments, metronome, chords, the Android release.

**Added by Andrian on 2026-12-25: fifteen languages,** those of the Android TV apps. English is the base; then Italian, Spanish, Brazilian Portuguese, French, German, Dutch, Polish, Turkish, Russian, Ukrainian, Japanese, Korean, Simplified and Traditional Chinese. The app follows the device's language, uses English when it is none of these, and one can be chosen in Settings.

**Never:** ads, accounts, tracking, sound leaving the device, a paid feature.

## What stays as it is

- How the pitch is measured, and the hold time of each instrument (0.6 to 1.2 s). ±3 cents stays the normal tolerance, out again past ±4.
- The four instruments, the 31 tunings, the custom tunings already saved, search.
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

### When a string counts as in tune

- It must stay within the tolerance for the hold time, **and its pitch must have stopped falling**. While it still falls, the needle moves as usual but the green does not fill.
- The rule looks at the sound, not at the instrument's name, so it also covers own tunings and lower tunings. Its limits are set on recordings of Andrian's guitar, not guessed.

### Own tunings

- **New** in the tunings list opens the editor with a copy of the tuning in use. The pencil on an own tuning opens it again.
- **Notes:** − and + move a string by a semitone. **Fine, in cents:** the same buttons move it by 1 cent, up to ±50. The speaker plays the string.
- From 1 to 8 strings. A string added goes on the thick side, a fourth below the last one.
- The tuning belongs to the instrument tab it was made in, and takes its hold time.
- An empty name becomes "My tuning". Closing with changes asks to save or discard. Deleting asks first; today it does not.
- **Share** sends a link that holds the tuning itself: nothing is stored anywhere. Opening it shows the editor, filled in, ready to save. A broken link opens the app as usual.
- Own tunings come first in the list, with their own heading. With none, there are no headings.

### Hearing a note

- Before Start, tapping a string plays it, and tapping it again stops it. It also stops by itself after 20 seconds, and when Start is pressed. While listening, tapping locks, so the app never hears itself.
- The sound has overtones, so that a phone's small speaker can play a low E.

### Three views of the panel

- **Needle**, **Strobe** and **Graph**, chosen in Settings or by tapping the panel.
- **Strobe:** three rows of stripes drift left when the string is low and right when it is high, and stand still when it is in tune. While the note holds, green spreads from the centre.
- **Graph:** the last 4 seconds. Above the line is high, below is low.
- Strobe and Graph show tenths of a cent.

### Settings for tuning

- **In tune within** ±1, ±3 or ±5 cents. ±1 stays only if real recordings show it can be reached and held.
- **Reference pitch** A4 from 400 to 480 Hz (436–445 today). Holding − or + runs faster.
- **Capo** from 1 to 12: every string moves up by that many semitones, and the tuning's name on the main screen says "capo 2", so it is not forgotten.
- **Note names:** C D E or Do Re Mi, on the panel, the strings and the lists.
- **Vibrate when in tune:** where the device can vibrate; elsewhere the row is not shown.

### Chromatic mode

- The first of the ready-made tunings, in every tab. It is remembered like any tuning.
- It shows the nearest of the 12 notes, with sharps, from the A4 in Settings.
- The five keys show the nearest note and its neighbours. Before Start they play the note. While listening they are not buttons: there is nothing to lock.
- Holding a note confirms it. There is no "all in tune".
- Range: at least from B0 (31 Hz) to E6 (1319 Hz).

### Which instruments

- Guitar, ukulele, bass and violin, as today. **An instrument is added only after it passes the tests on real recordings.** Attack and decay differ between instruments, and Andrian only has an acoustic guitar to test with.
- What the test on the virtual guitar showed: the pitch was read within a cent with sounds that die in 0.1 s to 3 s, with a very weak fundamental, and with the guitar tuned down to F♯1. A sound that dies in 0.2 s or less was read correctly but never confirmed: too short to hold. Two strings per note that differ (12 strings, mandolin) are read in the middle.
- So Chromatic says "Any note", not "any instrument".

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
- **Font:** Onest (open licence, OFL) instead of Nunito. Chinese uses the device's font. ♯ and ♭ on the keys are drawn, because Onest does not have them.
- **One scale:** corners 12, 16 or 32, or fully round; gaps in steps of 4; seven text sizes from 14 to 52. Fields, steppers and choices are 56 high, keys in a line of text or a sheet's title 48, Start and Stop 64.
- **Screens:** phone from 360 px wide, phone sideways, tablet both ways, computer. When wide, the panel is on the left and the rest on the right; tunings and settings open as a window on a computer.
- **Contrast:** text is at least 4.5:1 in both themes, lit lamps and symbols at least 3:1 (calculated from the colours).

Exact lamp patterns: `mockup/build/panel.py` and `icons.py`. Colours, sizes and text styles: the variables and styles in the FigCraft file.

### Icons

- **Everything you press that has a picture is a lamp key:** a small piece of the panel, with the picture lit on it. Settings, Stop, close, hear, edit, delete, share, − and +.
- All keys use one lamp and one pitch (2.6 every 3 px). A small picture has fewer lamps, never smaller ones, and is never scaled. The menus were made larger to give the keys room.
- **Signs that belong to a word stay smooth**, in the weight of the font: the arrow of "Tune up", the check, the search glass, the arrow beside the tuning's name.
- The three views are shown in Settings as three small panels.

### App icon

The tuning fork of the resting panel, in white lamps, with its sound in green. Three versions in one VectorCraft file: the normal icon, Android (which cuts its icon into any shape) and the browser tab, with fewer lamps because it is 16 to 32 px wide. The splash screen, the link preview picture and the theme colour follow the same look.

### Movement

Every movement says something, never delays a reading and never moves the layout. The lamps have a little inertia, like real ones: they light in 40 ms and fade in 160.

| What | How |
|---|---|
| Start | The panel lights from the button; the button shrinks into Stop. 0.5 s |
| Stop | The picture closes to a line, then to a point, like an old screen. 0.3 s |
| New note | Lights from the bottom, 0.26 s; its key trembles like a plucked string |
| Off pitch | The arrows run to the target, faster the further it is |
| In tune | Green fills while the note holds; then one green wave, 0.9 s, and the string's lamp flickers on |
| All in tune | The check is drawn, the wave crosses, the string lamps answer one by one |
| Another view | The new picture crosses from left to right. 0.3 s |
| At rest | The sound around the fork comes and goes. A tap makes the fork ring and sends a ripple from the finger |
| Microphone blocked | The bar is drawn across the microphone; a failed new try shakes the picture |
| A key pressed | A ring runs through its small lamps from the finger. The faders of Settings slide, the X is drawn from its centre |
| Lock, hear a string | The shackle closes by one lamp; the speaker's waves light in turn while it plays |
| Tuning chosen | The check is drawn, the sheet leaves, then only the letters that change turn over, from the thick string |
| Choices, switches, − and + | The thumb stretches as it slides; the value moves the way you pressed, and nudges at its limit |
| Own tuning deleted | The rows below close the gap. 0.2 s |
| Theme | Opens as a circle from the button, as today |

With reduced motion on, all of this is still: the pictures change at once and nothing moves at rest.

### What changes from today, beyond the look

| Today | New |
|---|---|
| Thinnest string on the left | Thickest on the left, as in the tuning's name (E A D G B E) |
| The string keys show the octave | The octave is on the panel |
| Tuning and settings at the top | At the bottom, near the thumb |
| Moves to the next string by itself | Waits for any string |
| Tapping a string chooses it | Tapping locks it; tapping again unlocks it. Before Start it plays the note |
| The X on an own tuning deletes it at once | A pencil opens the editor; deleting is there, and asks first |
| Confirmed after the hold time | Confirmed after the hold time, once the pitch has settled |
| "Permission denied", in English | A message that says what to do, translated |

### New texts

| English | Italian |
|---|---|
| Ready to tune | Pronto per accordare |
| Tap a string to hear it | Tocca una corda per sentirla |
| Playing E | Suona E |
| Pluck a string | Pizzica una corda |
| Any string, in any order | Una qualsiasi, in qualsiasi ordine |
| In tune | Accordata |
| Pluck string 4 | Pizzica la corda 4 |
| Locked. Tap D to unlock | Bloccata. Tocca D per sbloccarla |
| String 4, locked | Corda 4, bloccata |
| Chromatic / Any note | Cromatico / Qualsiasi nota |
| New / New tuning / Edit tuning | Nuova / Nuova accordatura / Modifica accordatura |
| Your tunings / All tunings | Le tue accordature / Tutte le accordature |
| Name / My tuning | Nome / La mia accordatura |
| Notes / Fine, in cents | Note / Fine, in cent |
| 6 strings / Save / Share | 6 corde / Salva / Condividi |
| Save your changes? / You changed "Drop D, my way". / Discard | Salvare le modifiche? / Hai modificato "Drop D, my way". / Scarta |
| Delete this tuning? / "Drop D, my way" cannot be brought back. / Keep / Delete | Eliminare questa accordatura? / "Drop D, my way" non si può recuperare. / Tieni / Elimina |
| Panel: Needle / Strobe / Graph | Pannello: Lancetta / Strobo / Grafico |
| In tune within | Accordata entro |
| Capo / No capo / Capo 2 | Capotasto / Nessuno / Capotasto 2 |
| Note names | Nomi delle note |
| Vibrate when in tune | Vibra quando è accordata |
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

Andrian has one acoustic guitar and no pedal or clip-on tuner, so the proof is built around that.

1. **Andrian's guitar.** A small test page, not part of the app, records what the app hears: each string plucked softly, normally and hard, in standard, tuned lower, and with a capo. About ten minutes of playing. Each recording is then measured slowly by a separate method, and the app's readings are compared with it. This shows whether the app reads the string right and when the pitch settles, but not whether the phone's clock is exact.
2. **Known tones from a computer into the phone**, from −5 to +5 cents: they check the phone itself. GuitarTuna, BOSS Tuner and Simply Tune can be tried on the same tones.
3. **Free recordings**, shifted by known cents, for the instruments Andrian does not have: violin and guitar (University of Iowa), bass (IDMT-SMT-Bass, whose licence only allows evaluation, so it stays out of the repository). For the ukulele no set with a clear open licence was found. Before each download: check the licence, then ask Andrian with name, source and size.

The method and every result go in `docs/accuracy.md`, linked from the README, with a line for each instrument: tested on a real one, tested on recordings, or **not tested yet**. The app and the README claim nothing beyond that page.

**One thing to look for in the recordings.** On the virtual guitar, very stiff strings read 1.3 to 2.7 cents sharp, because their overtones are sharp. If Andrian's guitar shows it too, the reading must allow for it.

## Approaches considered

**Look.** Liquid Glass (today): not suited to the job, for Andrian. A, a view of the strings, and C, a gauge: ugly, for Andrian. B1, a beam of light, and B3, a full-screen colour: not picked. **B2, the lamps: chosen by Andrian.**

**Icons.** Lamps alone on the background: they looked out of place, for Andrian. **Lamp keys, in larger menus: proposed here.**

**Finding the string.** A switch between automatic and manual, as some rivals have: one more thing to understand, and the wrong mode gives wrong advice. **Always automatic, tap to lock: approved by Andrian**, nothing to set up.

**Chromatic.** A tab or a button on the main screen: always in the way for a mode used now and then. **A row in the tunings list: proposed here**, it is where people already choose what to tune to.

**More instruments.** Adding viola, cello, double bass, mandolin and banjo now, with guessed settings: quick, but unproven. **Only what has been tested: chosen, after Andrian's doubt.**

**Different attacks and decays.** Settings guessed for every instrument, or **one rule that waits for the pitch to settle, whatever the instrument: proposed here**.

## How we know it is done

- On the virtual instruments, all the wrong-string cases of guitar, ukulele, bass and violin show the right string and no wrong advice.
- The 5 strings that settle flat in the test are not confirmed; the 6 that start sharp and settle in tune still are. The same holds on the recordings of Andrian's guitar.
- An own tuning can be made, changed, shared, opened from its link and deleted, and is still there after a restart.
- Six guitar strings already in tune still take 10 s or less (9.2 s today). Accuracy on synthetic sounds is no worse than today.
- With the network off, a site visited once opens and tunes.
- Every screen in the file matches the app, in both themes and at every size, in the fifteen languages.
- The whole test suite, the type check, the lint and the build pass.
- First load stays under 200 KB (150 KB today).

## Calls made here, open to correction

- Confirming a locked string leaves it locked.
- Chromatic is the first ready-made tuning, and always writes sharps.
- Tapping a string plays it before Start and locks it after.
- The names of the views, and tapping the panel to change them while listening. At rest a tap only makes the fork ring.
- In the tuning editor the fine values are written without "cents", because the choice above says it.
- From 1 to 8 strings; ±50 cents of fine adjustment.
- The new version of the site is used at the next opening, with no message.
- 200 KB as the limit for the first load.

## Left to the builder

How the panel is drawn (one canvas is the likely choice, with the reading as text for screen readers), how the plucked string is told from the ones ringing along, how the settling of the pitch is detected, the small Do Re Mi letters for Strobe and Graph and the octave digits other than 1 to 5 (not drawn yet), how the offline files are kept, and the order of the steps. Each step must be reviewable by itself. Nothing is merged, and so nothing goes live, without Andrian's OK.

## After it ships

- The Liquid Glass file, its background and `mockup/build` are removed, and `mockup/tokens` is exported again.
- The README's text and screenshots are redone.
- The landing page shows the app too, in another repository: tell Andrian it needs new pictures.
