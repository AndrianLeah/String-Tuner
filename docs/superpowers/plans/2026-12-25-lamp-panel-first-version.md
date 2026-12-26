# Lamp panel, first competitive version: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a tuner that knows which string you plucked, works offline, shows note and pitch on a panel of lamps, has the tools paid tuners have, and publishes how accurate it is.

**Architecture:** the measurement of the pitch stays as it is. In front of it goes a *pluck finder*, which looks only at the sound that is new and says which note started; the engine picks the nearest string and aims today's detector at it. The panel is a pure function from state to lamps, drawn on one canvas, and tested against the drawings. Screens are Vue components over a small kit in `src/ui`.

**Tech Stack:** Vue 3.5, TypeScript 6.0, Vite 8, vue-i18n 11, Web Audio, Canvas 2D, Vitest 5 with happy-dom, Capacitor 8. One new package: `@fontsource-variable/onest` 6.0.0 (OFL), in place of `@fontsource-variable/nunito`.

**Spec:** [`docs/superpowers/specs/2026-12-25-lamp-panel-first-version-design.md`](../specs/2026-12-25-lamp-panel-first-version-design.md). Read it before any task. Drawings: `mockup/string-tuner.figcraft` (exact positions: `mockup/build/build.py`), lamps: `mockup/build/panel.py` and `icons.py`, movement: `mockup/build/motion.src.html`.

## Global Constraints

- **Nothing goes live without Andrian's OK.** A push to `master` deploys the site. No merge, release or GitHub setting without it.
- No ads, accounts, tracking, paid feature, or sound leaving the device. No request to another site while the app runs.
- `src/tuner/detector.ts` and the hold times (guitar 1000 ms, bass 1200, ukulele 700, violin 600) do not change.
- In tune within ±3 cents by default, out again 1 cent further (±4).
- Six guitar strings already in tune take 10 s or less. First load under 200 KB.
- Storage keys `string-tuner-settings` and `string-tuner-config` and what is saved in them keep working.
- English is the base; the app speaks the 15 languages of Andrian's Android TV apps from Task 23 on. Until then every new text is written in English, Italian and Chinese; `locales.test.ts` demands the same keys and `{placeholders}`. English and Italian texts are the ones in the spec, word for word.
- Orange is off pitch, green is in tune, white is everything else. Never colour alone.
- Text contrast 4.5:1, lit lamps and symbols 3:1, in both themes. With reduced motion nothing moves.
- Before adding an instrument: tests on real recordings. None in this plan.
- Before each download (recordings, fonts outside npm): ask Andrian with name, source and size.
- Prettier with tabs. Commits: an imperative sentence, then why. No Claude attribution.
- Tests: `npx vitest run <files> --maxWorkers=2`. Slow suites run in separate files, in parallel. No Android build on this PC.

## Review Focus

Things the spec does not mention and people will meet. Each has its test in the task named.

1. **The microphone stops while tuning** (a call, a headset pulled out): the app must say so, not listen to silence for ever. Task 7.
2. **Two strings with the same note** (Slack Key GCEG, Open D ukulele are among the 31 tunings): each pluck ticks the next one still to tune, and "all in tune" can be reached. Task 3.
3. **The phone is locked or the app left and reopened while listening:** the sound comes back and the screen lock is asked for again. Task 9.
4. **Saved data that is broken or cannot be written** (private browsing, a full disk, an own tuning with a missing frequency): the app opens and tunes. Task 11.
5. **A second string plucked softly under a loud one:** it may go unnoticed, but the string on screen must still be the one that is really heard. Task 3.

---

## What was tried first

A throwaway trial on the virtual instruments settled the two open questions of the spec. Its code is not in the repository; Tasks 2 and 4 carry the method and every number.

| Case | Result |
|---|---|
| Any string plucked while any other rings, all 31 tunings | The right string in 48–112 ms, never a wrong one |
| The same with every string 40 cents flat or 35 sharp (guitar, ukulele, violin, 5-string bass) | Right, except 1 of 25 on the bass, flat: E1 ringing, then B0 |
| Six guitar strings in tune | 8.9 s (9.2 s today) |
| Strings that settle 5 or 8 cents flat | Not confirmed when the fall takes up to 1.5 s. A slow one, over 3 s, is still confirmed too early: Task 21 finds out how slow a real guitar is |
| Chromatic, all 66 notes from B0 to E6 | Within half a cent |
| Noise alone for 8 s; a string ringing on after the plucked one died; a peg being turned | No false new note |
| Second string half as loud, 0.5 s later | 28 of 30 found |
| Second string a fifth as loud, 1.2 s later | 14 of 30 found. The louder string stays on screen, read correctly |
| Wrong advice for a moment, right string | DADGAD, A3 plucked while G3 rings: 0.14 s. Violin and piccolo bass, the same string plucked again: 0.05 s |
| Low strings left ringing for 4 s under a G3 that dies in 0.5 s | G3 is not confirmed: its sound is drowned |
| Cost | 0.09 ms a tick |

These are synthetic sounds. Task 6 and Task 21 check them on a real guitar.

## Order

Three pull requests. Each leaves a whole, working app.

| | Tasks | What Andrian sees |
|---|---|---|
| **1. The tuner** | 1–9 | Today's look. Pluck any string; tap to lock; offline; the screen stays on; clear microphone messages; the recording page |
| **2. The lamp panel** | 10–20 | The new look, own tunings, reference tones, strobe, graph, chromatic, the new icon |
| **3. The proof** | 21–22 | `docs/accuracy.md`, limits set on the real guitar, clean-up |

Tasks 1–5 go in order. 6–9 can follow 3 in any order, one at a time: 7 and 9 touch the same files. 10–20 go in order, except 19, which can be done at any time. 21 needs Andrian's recordings, made with 6: ask for them as soon as pull request 1 is live.

## Files

```
src/tuner/     filter.ts pluck.ts settle.ts (new)   engine.ts (changed)   detector.ts (as is)
src/data/      tunings.ts (changed)   ownTuning.ts (new: edit, check, share)
src/panel/     glyphs.ts scenes.ts field.ts paint.ts motion.ts   LampPanel.vue   (new)
src/composables/  useAudioCapture useTuner useSettings useConfig (changed)
                  useReferenceTone useScreenOn (new)
src/services/  offline.ts share.ts (new)   storage.ts (changed)
src/ui/        UiLampKey UiMark UiToggle UiDialog (new)
               UiButton UiStepper UiSegmentedControl UiSearchField UiListRow UiSheet UiSection (redrawn)
               UiIcon UiIconButton UiStatusPill UiSurface, materials.css (removed in Task 18)
src/components/  GuitarTuner SettingsMenu TuningSelector (rewritten)
                 StringKeys Readout TuningEditor (new)
                 AppBackground CentsMeter StringChips TunerRing TuningPill (removed)
lab/           index.html recorder.ts   the recording page, a second Vite entry
scripts/       offline-plugin.ts size.mjs   screenshots/  accuracy/
```

---

# Pull request 1: the tuner

### Task 1: Raw sound, and a virtual guitar that behaves like one

Today the browser's filter follows the string, so a change of string leaves old, differently filtered sound in the buffer. The filter moves into our code.

**Files:**
- Create: `src/tuner/filter.ts`, `src/tuner/filter.test.ts`
- Modify: `src/composables/useAudioCapture.ts` (remove the `BiquadFilterNode`; buffer always `MAX_RAW_LENGTH`), `src/test/virtualInstrument.ts`
- Test: `src/composables/virtualGuitar.test.ts` (unchanged, must stay green)

**Interfaces:**
- Produces: `lowPass(input: Float32Array, from: number, cutoffHz: number, sampleRate: number, out: Float32Array): void`, a 2nd-order Butterworth over `input[from…]`, from rest; `FILTER_WARM_UP = 1500` samples.
- Produces, for tests: `PluckOptions` gains `attack?: number` (seconds to full loudness, default 0) and `glide?: { cents: number; seconds: number }` (starts that many cents away and settles exponentially). `VirtualInstrument.pluck()` first stops any sound within 90 cents of the new one: a real string cannot ring twice. The fake analyser generates only the samples since its last call and keeps the rest, so noise does not change under a sound already heard.

- [ ] **Step 1: Write the failing test**

```ts
it.each([[100, 0], [990, -3], [9900, -43]])('at 990 Hz cutoff, %i Hz comes out at %i dB', (hz, db) => {
	const x = Float32Array.from({ length: 9600 }, (_, i) => Math.sin((2 * Math.PI * hz * i) / 48000))
	const y = new Float32Array(x.length)
	lowPass(x, 0, 990, 48000, y)
	const rms = (a: Float32Array) => Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length)
	expect(20 * Math.log10(rms(y.subarray(4800)) / rms(x.subarray(4800)))).toBeCloseTo(db, 0)
})
it('a plucked string replaces its own earlier sound', () => { /* pluck 110 at 0 and at 0.5 s: peak after 1 s ≤ peak of one pluck */ })
```

- [ ] **Step 2: Run it.** `npx vitest run src/tuner/filter.test.ts` → FAIL, no such module.
- [ ] **Step 3: Implement `lowPass`**, and in `tick()` filter the newest `plan.rawLength + FILTER_WARM_UP` samples at `lowPassCutoff(targetHz)`. The level for the noise gate is the RMS of the filtered samples, as today.
- [ ] **Step 4: Run** `npx vitest run src/tuner src/composables --maxWorkers=2` → PASS, accuracy tests included, with their limits untouched.
- [ ] **Step 5: Commit** "Filter the sound in our own code, not in the browser".

### Task 2: The pluck finder

**Files:** Create `src/tuner/pluck.ts`, `src/tuner/pluck.test.ts`

**Interfaces:**
- Consumes: `lowPass`, `FFT`.
- Produces:

```ts
export interface PitchRange { lowHz: number; highHz: number }
export interface Pluck {
	/** Pitch of a note that has just started, told once; null otherwise */
	onset: number | null
	/** A new sound is there but not yet understood: nothing should be read */
	starting: boolean
}
export interface PluckFinder { hear(samples: Float32Array, now: number): Pluck; reset(): void }
export function createPluckFinder(range: PitchRange, sampleRate: number): PluckFinder
```

- [ ] **Step 1: Write the failing tests.** Helper `hearAll(finder, instrument, ms)` steps 16 ms at a time and returns the onsets with their times.

```ts
it('tells the note 48–112 ms after the pluck, once', …)            // E2, A2, D3, G3, B3, E4 alone: 1 onset each, within 60 cents
it('hears E4 over a ringing E2, its 4th harmonic', …)              // onset ≈ 330 Hz, not 82
it('hears E2 over a ringing E4', …)                                // onset ≈ 82
it('hears the same string plucked again', …)                       // 2 onsets
it('is not fooled by two ringing strings that beat', …)            // D2 40 cents flat + D3: 2 onsets in 3 s
it('hears nothing in 8 s of noise at 0.06', …)                     // []
it('hears a bowed note that swells for 300 ms', …)                 // G3, attack 0.3: 1 onset
it('follows no peg: 40 cents a second gives no new note', …)       // 1 onset in 2 s
it('has no onset outside its range', …)                            // range of a bass: never < lowHz or > highHz
```

- [ ] **Step 2: Run** → FAIL, no such module.
- [ ] **Step 3: Implement.** The method, once per tick:
  1. Low-pass at 2.5 × `highHz`; average down to the lowest rate that is still ≥ max(16 × `highHz`, 6000 Hz).
  2. One Hann window of max(50 ms, 3 periods of `lowHz`), zero-padded to twice its length. Power spectrum `a[k]`, from 0.7 × `lowHz` up.
  3. `fresh[k] = max(0, a[k] − held[k])`. `held` is the loudest each bin has been, taken from spectra at least one window old, fading with a time constant of 1 s. This is what makes ringing and beating strings invisible.
  4. Autocorrelation of `fresh` (inverse FFT), divided by the window's own. Its peaks between `lowHz` and `highHz` are candidates if the pitch has energy of its own: ≥ 5% of `fresh` at f or 2f, **and** ≥ 6% at f, 3f or 5f (a sub-octave has none). Take the first candidate ≥ 0.85 × the best.
  5. It is a new note if its peak is ≥ 0.6 and either `fresh` is ≥ 25% of all the sound, or ≥ 6% and at least half of what sounds at its first four harmonics.
  6. Tell it when two ticks in a row agree within 60 cents. While the same sound goes on, tell again only if the pitch moves by more than 250 cents (a first guess an octave off).
- [ ] **Step 4: Run** → PASS, in under 10 s.
- [ ] **Step 5: Commit** "Find the note that has just been plucked".

### Task 3: Any string, in any order, and tap to lock

**Files:**
- Modify: `src/tuner/engine.ts`, `src/composables/useAudioCapture.ts`, `src/composables/useTuner.ts`, `src/components/GuitarTuner.vue`, `src/components/StringChips.vue`, `src/ui/icons.ts` (a `lock`), `src/locales/*.json`
- Test: `src/composables/useTuner.test.ts` (the parts on order rewritten), `src/composables/virtualGuitar.test.ts`, create `src/composables/anyString.test.ts`

**Interfaces:**
- `AudioFrame` gains `onset: number | null`. `useAudioCapture` gains `setRange(range: PitchRange): void`, and `startCapture` takes `{ targetHz, range }`. It owns the finder; on an onset it sends one frame with only `onset` set, then keeps `pitch` at 0 until the sound since the onset fills the window: `plan.rawLength / sampleRate − 40 ms`. While `starting`, `pitch` is 0.
- `TunerEngine`: `lockedStringIndex` and `selectString` go. In their place:

```ts
readonly stringIndex: number | null   // being read; null until the first pluck
readonly lockedIndex: number | null
readonly range: PitchRange            // 500 cents beyond the lowest and the highest string
toggleLock(index: number): void       // the same string: unlock; another: the lock moves
```

- `useTuner` returns `stringIndex`, `lockedIndex`, `toggleLock` as refs and function, and `level: Ref<number>` (0–1, from the RMS: −60 dBFS is 0, −10 dBFS is 1).

- [ ] **Step 1: Write the failing tests** in `anyString.test.ts`, through the real `useTuner` and the virtual instrument. `pluckAfter(tuning, first, second, options)` plucks one string, waits, plucks the other and returns `{ strings, hints }` seen from 130 ms after the second pluck.

```ts
describe.each(['std6', 'uke_std', 'bass_std4', 'violin_std'])('%s: any string while any other rings', (id) => {
	it('shows the plucked one and no wrong advice', async () => {
		for (const [first, second] of allPairs(id)) {
			const seen = await pluckAfter(preset(id), first, second)
			expect(seen.strings, `${first}>${second}`).toEqual([second])
			expect(seen.hints.filter((h) => h === 'too-high' || h === 'too-low')).toEqual([])
		}
	})
	it('says which way to turn when it is 40 cents flat', …)          // hints: only 'too-low'
})
it('tunes six strings from the thin one down, one pluck each, in under 10 s', …)
it('two strings with the same note are tuned one after the other', …)  // uke_slack: G4 plucked twice → tuned 0, then 3; then allTuned
it('a string goes to the nearer neighbour', …)                       // std6: 95.0 Hz → 0 (E2, +246), 97.0 Hz → 1 (A2, −218)
it('a soft second string leaves the loud one on screen, read right', …) // amplitude 0.03 over 0.3: stringIndex and hint of the loud one
it('a string that rings on does not take over when the plucked one dies', …) // E2 decay 5, E4 decay 0.3: stringIndex stays 5 for 4 s
it('locked: reads that string even 6 semitones off, and confirming keeps the lock', …)  // toggleLock(2), D3 at −600: 'too-low'; at 0: tuned has 2, lockedIndex 2
it('locked: another string plucked shows nothing', …)                // toggleLock(2), pluck E4: hint null for 2 s
it('tapping it again, changing the tuning or stopping unlocks', …)   // lockedIndex null each time; tapping 3 while 2 is locked → 3
it('a tuned string plucked again stays tuned, unless it settles out of tune', …) // −20 cents for 1 s → out of tunedStrings
it('says nothing until the first pluck', …)                          // stringIndex null, hint null
```

- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement in `engine.ts`.** The nearest string wins; between strings within 1 cent of each other, one not yet tuned. A new onset on the string being read clears the needle, not its tuned mark. A confirmed string stays the one being read; a mark is removed after `cfg.stableMs` outside the tolerance. A locked string is read without waiting for an onset. Nothing is shown before `MIN_READINGS_IN_TUNE` readings (today the first two can say "tune up" on a string in tune).
- [ ] **Step 4: Wire the screen.** A chip calls `toggleLock`; a locked one shows the lock where the check goes. Before the first pluck the readout says `tuner.pluck` ("Pluck a string") and `tuner.anyString` ("Any string, in any order"). Rewrite the tests that expected the move to the next string.
- [ ] **Step 5: Run** `npx vitest run src --maxWorkers=2`, `npm run lint`, `npm run build` → PASS.
- [ ] **Step 6: Commit** "Read any string, in any order, and lock one with a tap".

### Task 4: Wait for the pitch to settle

**Files:** Create `src/tuner/settle.ts`, `settle.test.ts`; modify `engine.ts`; test `src/composables/settling.test.ts`

**Interfaces:**

```ts
export const SETTLE = { windowMs: 400, minMs: 240, minReadings: 5, horizonS: 1.5 }
export interface SettleTracker {
	add(cents: number, now: number): void
	/** Will it end below −tolerance if it goes on falling as it does now? */
	fallsOut(needle: number, toleranceCents: number): boolean
	reset(): void
}
export function createSettleTracker(): SettleTracker
```

`TunerEngine` gains `setTolerance(cents: number): void` (default 3; released at `cents + 1`).

- [ ] **Step 1: Write the failing tests**, each on E2 and on G3 with `glide`:

```ts
it.each([[-5, 10, 0.5], [-5, 10, 1], [-5, 15, 1.5], [-8, 15, 1], [-8, 20, 1.5]])('ends %i, from +%i over %f s: not confirmed in 4.5 s', …)
it.each([[0, 5, 0.5], [0, 10, 0.5], [0, 20, 0.5], [0, 10, 1], [2, 10, 0.5], [-2, 10, 0.5]])('ends %i, from +%i over %f s: confirmed within 3 s', …)
it('steady and in tune: confirmed as fast as today', …)               // ≤ 1300 ms after the pluck on E2
it('while it falls the green does not fill', …)                      // stabilityProgress < 0.2 while the slope is steeper than 4 cents/s
it('a noisy room does not stop a steady string', …)                  // noise 0.03: confirmed ≤ 1600 ms
```

- [ ] **Step 2: Run** → FAIL: the first five are confirmed today.
- [ ] **Step 3: Implement.** A least-squares line through the readings of the last 400 ms gives the slope; `fallsOut` is `needle + min(0, slope) × horizonS < −tolerance`. With less than 240 ms or 5 readings it is false. When it is true the hold time runs backwards at the same speed; it does not jump to zero.
- [ ] **Step 4: Run** `src/tuner src/composables` → PASS, six strings still under 10 s.
- [ ] **Step 5: Commit** "Confirm a string only once its pitch has settled".

### Task 5: Chromatic, in the engine

**Files:** Modify `src/data/tunings.ts`, `src/tuner/engine.ts`; test `src/data/tunings.test.ts`, `src/composables/chromatic.test.ts`

**Interfaces:** `TuningPreset` gains `chromatic?: true`. Export `CHROMATIC: TuningPreset` (`id: 'chromatic'`, `category: 'guitar'`, B0 to E6, 66 notes, sharps), **not** inside `PRESET_TUNINGS`. It reaches the list in Task 16.

- [ ] **Step 1: Write the failing tests**

```ts
it('reads every note from B0 to E6 within half a cent, 31 cents flat and 18 sharp', …)  // 132 cases, 900 ms each
it('moves to the next note when the pitch glides past half way', …)  // A2 to A#2 at 40 cents/s: stringIndex moves once, near +55
it('holding a note confirms it, and there is never an "all in tune"', …)  // after 1.3 s tunedStrings is {that note}, allTuned false
it('a new note forgets the confirmed one', …)                        // A2 confirmed, then B2 plucked → tunedStrings empty
```

- [ ] **Step 2: Run** → FAIL. **Step 3: Implement:** range 60 cents beyond the ends; when the needle stays beyond ±55 cents for 3 readings, read against the neighbour. **Step 4: Run** → PASS in under 20 s. **Step 5: Commit** "Add the chromatic tuning to the engine".

### Task 6: The recording page

**Files:** Create `lab/index.html`, `lab/recorder.ts`, `lab/wav.ts`, `lab/wav.test.ts`; modify `vite.config.ts` (second entry), `tsconfig.app.json` (include `lab`), `useAudioCapture.ts` (export `MIC_CONSTRAINTS`)

A plain page at `/String-Tuner/lab/`, not linked from the app and marked `noindex`. It has to be on the site because a phone gives the microphone only to a secure page. Say this to Andrian when asking for the merge.

- [ ] **Step 1: Failing test:** `encodeWav(samples, 48000)` starts with `RIFF`, says 1 channel, 16 bit, 48000 Hz, and decodes back within 1/32767.
- [ ] **Step 2: Implement** `encodeWav(samples: Float32Array, sampleRate: number): Blob`.
- [ ] **Step 3: Build the page.** It asks one take at a time, in Italian and English: *string · softly / normally / hard*, for standard, half a tone lower and capo 2: 54 takes of 4 s. Each starts by itself at the pluck, can be repeated, and is kept on the phone (IndexedDB) so a closed page loses nothing. The microphone settings are the app's own, `MIC_CONSTRAINTS`. At the end one button shares or saves a single file, `guitar-<date>.zip` (stored, not compressed), with `takes.json`: tuning, string, strength, sample rate, the device's own name for itself.
- [ ] **Step 4: Check** in Chrome with a fake microphone: ten takes, reload, all still there, the file opens and every WAV plays.
- [ ] **Step 5: Commit** "Add a page that records a guitar for the accuracy tests".

### Task 7: Say what is wrong with the microphone

**Files:** Modify `useAudioCapture.ts`, `useTuner.ts`, `GuitarTuner.vue`, `src/locales/*.json`; create `src/composables/microphone.test.ts`

**Interfaces:** `captureError: string` becomes `problem: Ref<MicProblem | null>`, `type MicProblem = 'blocked' | 'missing' | 'busy' | 'failed' | 'lost'`. Texts: `mic.<problem>.title`, `mic.<problem>.body`, `mic.blocked.bodyAndroid`, `mic.retry`, `mic.asking.title`, `mic.asking.body`.

- [ ] **Step 1: Write the failing tests**

```ts
it.each([['NotAllowedError', 'blocked'], ['SecurityError', 'blocked'], ['NotFoundError', 'missing'], ['OverconstrainedError', 'missing'],
	['NotReadableError', 'busy'], ['AbortError', 'busy'], ['TypeError', 'failed']])('%s is "%s"', …)
it('has no microphone API: failed, not a crash', …)                  // navigator.mediaDevices undefined
it('the track ends while listening: stops, and says it was lost', …) // track 'ended' → isListening false, problem 'lost'
it('Start again clears the problem', …)
it('never shows the browser’s own words', …)                         // the error's message is not in the page
```

- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** On Android (`Capacitor.getPlatform() === 'android'`) "blocked" uses `bodyAndroid`. `lost` is new: **The microphone stopped / Start again when you are ready.** · **Il microfono si è fermato / Riavvia quando sei pronto.** Show title, body and **Try again** in today's readout. **Step 4: Run** → PASS. **Step 5: Commit** "Explain every microphone problem in the user's language".

### Task 8: Open without a connection

**Files:** Create `scripts/offline-plugin.ts`, `src/services/offline.ts`, `src/services/offline.test.ts`; modify `vite.config.ts`, `src/main.ts`

**Interfaces:** `workerSource(files: string[], version: string): string` (exported by the plugin); `registerOffline(): void`, which does nothing in development and on Android.

- [ ] **Step 1: Write the failing tests.** Run `workerSource(['', 'a.js'], 'v2')` in a fake worker scope with fake `caches` and `fetch`:

```ts
it('install: keeps every file, and does not take over', …)           // cache 'string-tuner-v2' has both; skipWaiting never called
it('activate: removes only its own older caches', …)                 // 'string-tuner-v1' gone, 'other-app' kept
it('offline: opens the page and its files from the cache', …)        // navigation → index; a.js → a.js
it('a failed download leaves the old version in place', …)           // install rejects
it('leaves other addresses alone', …)                                // POST, other origins, /lab/: not answered
```

- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** The plugin emits `sw.js` after the build with all of `dist` except `lab/`, `screenshots/` and `og-image`; `version` is a hash of the list with each file's contents. **Step 4: Run** → PASS.
- [ ] **Step 5: Check for real:** `npm run build && npm run preview`, open once, stop the server, reload: it opens and Start works. Build again with a changed word: the old text stays until the tab is closed and opened.
- [ ] **Step 6: Commit** "Open the web app without a connection".

### Task 9: Keep the screen on, and come back well

**Files:** Create `src/composables/useScreenOn.ts`, `useScreenOn.test.ts`; modify `useTuner.ts`, `useAudioCapture.ts`

**Interfaces:** `useScreenOn(active: Ref<boolean>): void`

- [ ] **Step 1: Write the failing tests**

```ts
it('asks for it while listening and lets go at Stop', …)
it('asks again when the page is shown again, only if still listening', …)
it('does nothing where it is missing or refused', …)                 // no throw, no message
it('wakes the sound up when the page comes back', …)                 // AudioContext 'suspended' → resume() on visibilitychange
```

- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** with `navigator.wakeLock`; the WebView supports it like Chrome does (MDN), to be checked on a device before the Android release. **Step 4: Run** → PASS. **Step 5: Commit** "Keep the screen on while tuning".
- [ ] **Step 6: Pull request 1.** README: update "Features", "Signal Processing Architecture" and "Measured on the virtual instrument". Whole suite, lint, build. Open the pull request and give Andrian a build to try on their phone before asking for the merge.

---

# Pull request 2: the lamp panel

### Task 10: The settings the new screens need

**Files:** Modify `useSettings.ts`, `useSettings.test.ts`, `useConfig.ts`, `useConfig.test.ts`, `src/data/tunings.ts`, `useTuner.ts`

**Interfaces:**

```ts
interface AppSettings { theme; language; referencePitch: number          // 400–480 now
	toleranceCents: 1 | 3 | 5; capo: number /* 0–12 */; noteNames: 'letters' | 'solfege'
	view: 'needle' | 'strobe' | 'graph'; vibrate: boolean }
// defaults: 440, 3, 0, 'letters', 'needle', true.   Export the types NoteNames and PanelView
setSetting<K extends keyof AppSettings>(key: K, value: AppSettings[K]): void   // checked and clamped; replaces the single setters, whose callers change with it
applyCapo(tuning: TuningPreset, frets: number): TuningPreset                    // notes and frequencies up; CHROMATIC unchanged
noteName(note: string, options: { flats?: boolean; names: NoteNames }): { name: string; sign: '♯' | '♭' | null }
useTuner(activeTuning: Ref<TuningPreset>, toleranceCents: Ref<number>)
```

- [ ] **Step 1: Failing tests:** settings saved by today's version keep every value and get the defaults for the rest; each invalid value alone falls back to its default; A4 480 is kept and 481 becomes 480; `applyCapo(std6, 2)` is F♯2 B2 E3 A3 C♯4 F♯4 with frequencies × 2^(2/12); `noteName('G#', { names: 'solfege' })` is `Sol ♯`, with `flats` `La ♭`; `C D E F G A B` are `Do Re Mi Fa Sol La Si`; a new tolerance reaches a running tuner without restarting it; a new capo starts the tuning over.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** (`activeTuning` = calibrate ∘ capo). **Step 4: Run** → PASS. **Step 5: Commit** "Add tolerance, capo, note names, view and vibration to the settings".

### Task 11: Own tunings: the data and the link

**Files:** Create `src/data/ownTuning.ts`, `ownTuning.test.ts`, `src/services/share.ts`; modify `useConfig.ts`, `storage.ts`, tests

**Interfaces:**

```ts
interface TuningString { note; octave; frequency; cents?: number }     // frequency includes the cents
export const MAX_STRINGS = 8, MAX_CENTS = 50, MAX_NAME = 40            // notes B0…E5, so that a capo of 12 still ends at E6
export type OwnTuning = Pick<TuningPreset, 'name' | 'category' | 'preferFlats' | 'tuning'>
stringAt(midi: number, cents?: number): TuningString;  midiOf(s: TuningString): number
move(s, semitones): TuningString;  fine(s, cents): TuningString         // both stop at their limits
addString(list): TuningString[]                                         // thick side, 5 semitones below, never under B0
removeString(list): TuningString[]                                      // the thickest; never the last one
encodeTuning(t: OwnTuning): string;  decodeTuning(text: string): OwnTuning | null
shareLink(t): string            // https://andrianleah.github.io/String-Tuner/#tuning=<base64url JSON [1, category, name, [[midi, cents], …]]>
shareTuning(t): Promise<'shared' | 'copied' | 'failed'>                 // navigator.share, else the clipboard
useConfig: saveTuning(t: OwnTuning, id?: string): string;  deleteCustomTuning(id)   // exists today
```

The tuning goes after `#`, so it is never sent to the server.

- [ ] **Step 1: Failing tests:** encode → decode gives the same tuning, with `É`, `弦` and an emoji in the name; `decodeTuning` is null for: empty, not base64, not JSON, version 2, 0 or 9 strings, a note outside B0–E5, 51 cents, a cent that is not whole, an unknown category; a name over 40 is cut, an empty one becomes "My tuning" at save; `<img onerror>` in a name comes out as text; an own tuning with a missing or `NaN` frequency in storage is dropped and the others are kept; `localStorage` that throws on read or write: the app opens and a change lasts until it is closed.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** Storage wraps every call. **Step 4: Run** → PASS. **Step 5: Commit** "Make, save and share own tunings".

### Task 12: The lamps: what is lit

**Files:** Create `mockup/build/fixture.py`, `src/panel/glyphs.ts`, `src/panel/scenes.ts`, `src/panel/scenes.test.ts`, `src/panel/panel.fixture.json`

**Interfaces:**

```ts
export const COLS = 37, ROWS = 50
export type Tone = 0 | 1 | 2                                            // ink, off, ok
export type Put = (col: number, row: number, tone: Tone, light: number) => void   // the brighter one wins
export interface PanelState {
	scene: 'rest' | 'asking' | 'level' | 'tune' | 'tone' | 'done' | 'blocked'
	note: string | null; sign: '♯' | '♭' | null; octave: number | null; names: NoteNames
	cents: number | null; inTune: boolean; hold: number; clarity: number; level: number
	view: PanelView; trace: readonly number[]
}
export function drawScene(state: PanelState, clock: { t: number /* ms in this scene */; phase: number /* of arrows, stripes, waves */ }, put: Put): void
export const curve: (cents: number) => number                          // sign · min(1, |c| / 50)^0.8
export const LAMP_ICONS: Record<LampIcon, readonly string[]>           // rows of '#', from icons.py
export type LampIcon = 'close' | 'plus' | 'minus' | 'settings' | 'speaker' | 'edit' | 'delete' | 'share' | 'lock' | 'stop'
```

- [ ] **Step 1: Write the fixture** with `fixture.py`: for each state below, the drawing's own `panel()` gives 50 strings of 37 characters, `' '` for off and one letter per tone and eighth of brightness (`a`–`h`, `i`–`p`, `q`–`x`). States: rest · asking (the drawing's "Starting") · level 0.6 · A2 −28 · D3 +22 · A2 in tune with hold 0.6 · confirmed · F♯1 · E♭2 · Sol3 −28 · strobe −4.2 · strobe in tune · graph · playing E2 · done · blocked.
- [ ] **Step 2: Failing test:** `it.each(states)('%s is the drawing, lamp for lamp')`: same lamps, same tone, brightness within one eighth.
- [ ] **Step 3: Port** the shapes as rows of `#` in `glyphs.ts`, and `panel()` as `drawScene`. Two sets are missing and are drawn here: the digits `0` and `6` (6 × 10, like the others), and Do Re Mi for Strobe and Graph (15 tall, stroke 2). Test: each letter and digit is unlike every other in at least 8 lamps. Show Andrian a picture of the new ones.
- [ ] **Step 4: Run** → PASS. **Step 5: Commit** "Port the lamp panel's pictures to the app".

### Task 13: The lamps: light and movement

**Files:** Create `src/panel/field.ts`, `motion.ts`, `paint.ts`, `LampPanel.vue`, `field.test.ts`, `motion.test.ts`, `LampPanel.test.ts`

**Interfaces:**

```ts
export class LampField {                                                // no canvas inside
	constructor(cols: number, rows: number)
	readonly light: Float32Array                                          // now, 3 per lamp: ink, off, ok
	begin(): void;  put: Put;  step(ms: number, still: boolean): boolean   // false once nothing changes
	snapshot(): Snapshot                                                  // a frozen copy of what is lit
}
export type Front = 'up' | 'down' | 'right' | { col: number; row: number }
export function changeScene(field, from: Snapshot, front: Front, progress: number): void
export function paint(ctx, field, look: LampLook): void                // sizes and colours from the tokens
// LampPanel.vue: props state: PanelState; emits tap({ col, row })
```

- [ ] **Step 1: Failing tests:** a lamp reaches 95% in 40 ms and falls under 5% in 160; `step` returns false at rest; during a change, lamps the front has not reached show the old picture even if the state has changed; with `still`, one step gives the final picture and there is no front; `LampPanel` mounts where `getContext` returns null; it stops asking for frames when nothing moves, when the page is hidden and when it is removed; its canvas is `aria-hidden`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** the panel's rows of the spec's Movement table, from `motion.src.html`: Start 520 ms from the button; Stop to a line then a point, 300 ms; new note upwards, 260; arrows faster the further off; hold, then one green wave of 900; check drawn, wave across; another view left to right, 320; the fork's sound, its ring and the ripple at a tap; the bar across the microphone and the shake. Canvas at the device's pixel ratio, at most 3; the glow only in the dark theme.
- [ ] **Step 4: Check the cost** in Chrome with the CPU slowed 4×: a frame under 8 ms while tuning, and no frames at all while a static picture is up.
- [ ] **Step 5: Run** → PASS. **Step 6: Commit** "Draw the lamp panel and its movements".

### Task 14: The kit: colours, font, lamp keys, controls

**Files:** Create `UiLampKey`, `UiMark`, `UiToggle`, `UiDialog`; modify the other pieces named below, `tokens.css`, `src/main.ts`, `package.json`; test `ui.test.ts`

The pieces today's screens still use (`UiIcon`, `UiIconButton`, `UiStatusPill`, `UiSurface`, `materials.css`, `icons.ts`, the old tokens) stay beside the new ones, so the app builds after every task. Task 18 removes them. In between the app looks mixed: that is why this pull request is merged whole.

**Interfaces:**

```ts
UiLampKey:  icon: LampIcon; label: string; size?: 48 | 56 | 64; round?: boolean (default true); active?: boolean
UiMark:     name: 'up' | 'down' | 'check' | 'chevron' | 'search' | 'clear' | 'plus' | 'sharp' | 'flat'   // smooth, 24 box
UiButton:   variant: 'main' | 'plain' | 'danger'; loading; block
UiStepper:  as today, with lamp keys; holding a key repeats after 400 ms, every 80 ms, every 20 ms after 2 s
UiToggle:   label; v-model: boolean            // role="switch"
UiDialog:   title; body; main: { label, danger? }; quiet: { label }; emits main, quiet, cancel   // Escape cancels
UiSheet, UiSegmentedControl, UiListRow, UiSearchField, UiSection: same props, redrawn
```

- [ ] **Step 1: Failing tests:** the tokens in `tokens.css` equal `THEME` and `SCALE` of `mockup/build/tokens.py` (a table in the test: both themes, radii 12/16/32, sizes 48/56/64/72, durations 40/160/120/200/320/900); text pairs reach 4.5:1 and lamp pairs 3:1, computed in the test; a held stepper repeats and stops at its bound; a toggle switches with Space; a dialog holds the focus and gives it back; the existing keyboard tests still pass.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** from the Components page of the file. Movements: a ring through a key's lamps from the finger; the faders slide when settings open; the ✕ is drawn from its centre; the shackle closes; the speaker's waves; the segmented thumb stretches; a stepper's value moves the way you pressed and nudges at the limit.
- [ ] **Step 4: Run** → PASS. **Step 5: Commit** "Add lamp keys, the new controls and Onest".

### Task 15: The main screen

**Files:** Rewrite `GuitarTuner.vue`; create `StringKeys.vue`, `Readout.vue`, `useReferenceTone.ts` and tests; remove `AppBackground`, `CentsMeter`, `StringChips`, `TunerRing`, `TuningPill`, `src/assets/background`

**Interfaces:**

```ts
useReferenceTone(): { playing: Ref<number | null>; play(id: number, hz: number): void; stop(): void }
	// 6 harmonics (1, .6, .4, .25, .15, .1), in over 20 ms, out over 80 ms, stops itself after 20 s
StringKeys: tuning; current; locked; playing; tuned: ReadonlySet<number>; hint; listening; emits press(index)
GuitarTuner keeps `trace`: 31 needle values over the last 4 s, emptied by a new note
Readout:    title; tone: 'ink' | 'off' | 'ok'; arrow?: 'up' | 'down'; cents?: string; detail; frequency?
```

- [ ] **Step 1: Failing tests**

```ts
it('has the thickest string on the left: E A D G B E', …)
it('before Start a string plays; again, it stops; another, it changes', …)
it('stops the tone by itself after 20 s, and at Start before the microphone opens', …)
it('while listening a string locks, and never plays', …)
it('chromatic: five keys, nearest note in the middle, not buttons while listening', …)  // before any note: G G♯ A A♯ B around A4
it('chromatic says "Accordato" in Italian, the strings say "Accordata"', …)
it.each(…)('says "%s" when %s', …)                    // the 14 states of the spec's texts: ready, playing, asking, pluck, any string, tune up, tune down, hold, in tune, locked waiting, locked reading, all in tune, nearest note, each microphone problem
it('shows whole cents on the needle, tenths on strobe and graph, with − not -', …)
it('names the capo beside the tuning', …)             // "Standard, capo 2"
it('tells a screen reader the string and the advice once each, not every cent', …)
it('a tap on the panel changes the view while listening and is remembered; at rest it does not', …)
it('vibrates 30 ms when a string is confirmed, if on and if the device can', …)
```

- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** Positions for each size: `content()` and `big()` in `build.py`. `AndroidManifest.xml` gets `android.permission.VIBRATE`. Movements here: the plucked key trembles, its lamp flickers on when tuned, the key lamps answer one by one when all are, Start shrinks into Stop.
- [ ] **Step 4: Run** → PASS. **Step 5: Look** at it beside the drawings: 360 × 640, 390 × 844, 844 × 390, 820 × 1180, 1180 × 820, 1440 × 900, both themes; and eight strings at 360 px, with no sideways scroll. **Step 6: Commit** "Put the lamp panel on the main screen".

### Task 16: The list of tunings

**Files:** Rewrite `TuningSelector.vue`; modify `useConfig.ts`; tests in `components.test.ts`

- [ ] **Step 1: Failing tests:** Chromatic / "Any note" is the first ready-made row in all four tabs and is remembered; with own tunings there are two headings, "Your tunings" first, without any there are none; own tunings show only in their instrument's tab; search finds them by name and by note, in the note names chosen (`re la` finds D A in Do Re Mi); the pencil opens the editor and does not choose; New opens it on a copy of the tuning in use, without capo and at A4 = 440 (if that one is Chromatic or of another instrument: of the first in this tab); no ✕ deletes anything; choosing draws the check, then closes.
- [ ] **Step 2–4:** FAIL → implement → PASS. After a choice only the letters that change turn over, from the thick string. **Step 5: Commit** "Redraw the tunings list, with chromatic and own tunings".

### Task 17: The tuning editor

**Files:** Create `TuningEditor.vue`, `TuningEditor.test.ts`; modify `GuitarTuner.vue` (opening a link)

**Interfaces:** props `draft: OwnTuning; id?: string` (absent: new); emits `saved(id)`, `deleted`, `close`.

- [ ] **Step 1: Failing tests**

```ts
it('moves a string by a semitone, and by a cent under Fine, up to ±50', …)
it('goes from 1 to 8 strings, adding on the thick side a fourth below', …)
it('plays a string with its cents, and stops at close', …)
it('an empty name is saved as "My tuning"', …)
it('closing with changes asks to save or discard; without, it does not', …)   // Escape, ✕ and a tap outside alike
it('deleting asks first; Keep keeps', …)
it('deleting the tuning in use goes back to Standard', …)
it('shares a link that opens the same tuning', …)                              // shareLink → location.hash → editor filled in, not saved
it('a broken link opens the app as usual, and the address is cleaned', …)
it('a link opened while tuning stops the tuner first', …)
```

- [ ] **Step 2–4:** FAIL → implement → PASS. The rows below a deleted one close the gap in 200 ms. After copying, the button says so for 2 s (`editor.copied`: "Link copied" · "Link copiato"). **Step 5: Commit** "Edit own tunings, down to the cent".

### Task 18: Settings

**Files:** Rewrite `SettingsMenu.vue`; tests. Remove `UiIcon`, `UiIconButton`, `UiStatusPill`, `UiSurface`, `materials.css`, `icons.ts`, the old tokens and `@fontsource-variable/nunito`: this was the last screen to use them

- [ ] **Step 1: Failing tests:** order and names as drawn: Panel, In tune within, Reference pitch, Capo, Note names, Vibrate when in tune, Theme, Language; the three views are small panels that move, and stand still with reduced motion; the vibration row is absent without `navigator.vibrate`; A4 goes from 400 to 480; "No capo", then "Capo 1"; every change works at once and survives a restart.
- [ ] **Step 2–4:** FAIL → implement → PASS. Then remove the old pieces; `grep -rn "glass\|nunito\|resonance" src index.html package.json` finds nothing, and lint and build pass.
- [ ] **Step 5: Commit** "Redraw Settings and remove the last of the old look".

### Task 23: Fifteen languages (after Task 18, before Task 19)

Asked for by Andrian on 2026-12-25. It comes here because every text is final by now, so each is translated once.

**Files:** Create `src/data/languages.ts`, `languages.test.ts`, `src/locales/{es,pt-BR,fr,de,nl,pl,tr,ru,uk,ja,ko,zh-Hans,zh-Hant}.json` (`zh.json` becomes `zh-Hans.json`); modify `src/i18n.ts`, `useSettings.ts`, `SettingsMenu.vue`, `src/main.ts`, `locales.test.ts`, tests

**Interfaces:**

```ts
LANGUAGES: readonly { code: AppLanguage; name: string }[]   // each name in its own language, English first
deviceLanguage(preferred: readonly string[]): AppLanguage    // the first one we speak, else 'en'
showLanguage(code: AppLanguage): Promise<void>               // loads its texts, then changes; English stays the fallback
```

- [ ] **Step 1: Failing tests:** the 15 languages have exactly the English keys and placeholders, and no text is empty; `deviceLanguage(['pt-PT'])` is `pt-BR`, `['zh-TW']` and `['zh-HK']` are `zh-Hant`, `['zh']` and `['zh-CN']` are `zh-Hans`, `['sv', 'de-AT']` is `de`, `['sv']` is `en`; a saved `zh` becomes `zh-Hans`; a language chosen in Settings survives a restart; if its file cannot be loaded, the app opens in English; numbers in the app follow the language (`2,5` in German).
- [ ] **Step 2–4:** FAIL → implement → PASS. English is in the first download, each other language is a file of its own, loaded when used and kept for offline. Settings → Language opens the list of the 15 names, the current one marked.
- [ ] **Step 5: Look** at every screen in the longest languages (German, Russian, Ukrainian, Polish) at 320 px, and in Japanese, Korean and both Chinese: nothing cut, nothing overlapping.
- [ ] **Step 6: Commit** "Speak fifteen languages".

### Task 19: The new icon everywhere

**Files:** `assets/icon-only.png`, `icon-foreground.png`, `icon-background.png`, `splash.png`, `splash-dark.png`, `assets/source/`; `public/favicon.*`, `apple-touch-icon.png`, `public/assets/icons/*`, `og-image.jpg`, `manifest.webmanifest`; `index.html`, `capacitor.config.ts`; the Android icons made by `npm run generate-assets`

- [ ] **Step 1:** Export the three artboards of `mockup/app-icon.vectorcraft` and run `npm run generate-assets`. The splash is the fork alone on `#1C1F21` (dark) and `#DFE2E0` (light).
- [ ] **Step 2: Manifest:** `theme_color` and `background_color` `#1C1F21`; the files are WebP, so `type` is `image/webp` (today it says `image/png`); the Android version is `maskable`, the normal one `any`. Test: every file named in the manifest and in `index.html` exists and has the size and type it claims.
- [ ] **Step 3: Look** at 16, 32, 192 and 512 px and in a round mask. **Step 4: Commit** "Give the app its new icon".

### Task 20: Every screen, checked

**Files:** `scripts/screenshots/` (all the README's pictures, one script), `scripts/size.mjs`, `package.json`, `.github/workflows/ci.yml`, `README.md`, `src/ui/README.md`, `docs/screenshots`, `public/screenshots`

- [ ] **Step 1: `npm run size`** adds up what the first visit downloads (page, JS, CSS, Latin font, compressed) and fails over 200 KB. Add it to CI after the build.
- [ ] **Step 2: Screens.** The script drives the build in Chrome with an oscillator through every state of `SCREENS` in `build.py`, at the six sizes, in both themes and three languages. Put them beside the drawings and fix the differences. Then look for: text cut off, sideways scroll, anything to press under 48 px (the string keys of 7 and 8 strings excepted), the largest system font.
- [ ] **Step 3: By hand:** keyboard only; a screen reader on the main screen and the editor; reduced motion; no network.
- [ ] **Step 4: README** with the new pictures and only what is true today. The accuracy lines say "measured on synthetic sounds" until Task 21.
- [ ] **Step 5: Pull request 2.** Whole suite, lint, build, size. A build for Andrian's phone, then ask for the merge. Tell them the landing page needs new pictures: it is another repository.

---

# Pull request 3: the proof

### Task 21: Andrian's guitar

Needs the file from Task 6. It stays in a folder outside the repository, passed to the scripts; the repository gets results and pitch traces only.

**Files:** Create `scripts/accuracy/reference.mjs`, `measure.mjs`, `src/test/traces/guitar.json`, `docs/accuracy.md`; modify `settle.ts`, `pluck.ts`, `engine.ts` only as the results demand

- [ ] **Step 1: The other method.** `reference.mjs` measures the fundamental of each take every 100 ms: a 0.5 s Hann window, zero-padded 8 times, a parabola through the log of the peak, then a least-squares fit of the phase. It shares no code with the app. Test: within 0.05 cents on synthetic strings, stiff ones included.
- [ ] **Step 2: Measure.** `measure.mjs` feeds each take to the app's own chain and writes for each: the right string or not, when it was first shown, the error against `reference.mjs` once settled, how far the pitch fell and how fast, when it was confirmed and where it ended.
- [ ] **Step 3: Decide on the numbers, and write each decision down.**
  - `SETTLE.horizonS`: long enough that no take confirmed ends outside the tolerance.
  - The finder's limits: no wrong string in the 54 takes.
  - Stiff strings: if the app reads more than 0.5 cents above the fundamental's own pitch, weigh the fundamental alone from the moment it is ≥ 20 dB above the noise, and test it.
  - ±1 cent: it stays only if at least 9 in 10 of the takes plucked normally are confirmed with it, with the target moved to each take's own settled pitch. Otherwise it is removed from Settings.
- [ ] **Step 4: Keep it true.** The traces of the 54 takes (cents every 16 ms, a few KB) become a test of the settling rule.
- [ ] **Step 5: Commit** "Set the limits on a real guitar".

### Task 22: Known tones, other instruments, and what we claim

- [ ] **Step 1: Tones.** `scripts/accuracy/tones.mjs` makes a file of E2, A2, D3, G3, B3, E4 with overtones, from −5 to +5 cents in steps of 1. Andrian plays it from the computer to the phone; GuitarTuna, BOSS Tuner and Simply Tune can hear the same file. It checks the phone, not the app.
- [ ] **Step 2: Recordings.** Ask Andrian, with licence, source and size, for: University of Iowa violin and guitar; IDMT-SMT-Bass (evaluation only, never in the repository). Measure them as in Task 21, each also shifted by −10, −3, +3 and +10 cents. Ukulele: "not tested yet".
- [ ] **Step 3: `docs/accuracy.md`:** the method, every result good or bad, how to repeat it, and one line for each instrument: tested on a real one, on recordings, or not tested yet. Include what the trial showed: a string plucked much more softly than one still ringing may go unnoticed. The README links it and claims nothing more.
- [ ] **Step 4: Clean up:** remove `mockup/string-tuner-liquid-glass.figcraft`, `mockup/background`, `mockup/png` and `mockup/build`; export `mockup/tokens` again; shorten `mockup/README.md`. `scenes.test.ts` keeps its fixture.
- [ ] **Step 5: Pull request 3.** Ask for the merge.

**Before an Android release, later:** the web address `/String-Tuner/` is also the base of the Android build (`vite.config.ts`), and the screen lock and vibration have not been tried in the WebView. Check all three on a phone.
