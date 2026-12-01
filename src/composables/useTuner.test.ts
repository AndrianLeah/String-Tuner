/**
 * The tuning engine, fed frame by frame. useAudioCapture is replaced by a stand-in that hands
 * useTuner's tick callback to the test, so each frame (pitch, clarity, share, spread, rms) is
 * chosen here and time only moves when the test moves it (fake timers, performance.now
 * included).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import { calibrateTuning, PRESET_TUNINGS, type TuningPreset } from '../data/tunings'
import type { AudioFrame } from './useAudioCapture'
import { useTuner } from './useTuner'

const capture = vi.hoisted(() => ({
	onTick: null as ((frame: AudioFrame) => void) | null,
	options: undefined as { targetHz?: number } | undefined,
	targets: [] as number[],
	starts: 0,
	stops: 0,
}))

vi.mock('./useAudioCapture', async () => {
	const { readonly, ref } = await import('vue')
	return {
		useAudioCapture() {
			const isCapturing = ref(false)
			return {
				isCapturing: readonly(isCapturing),
				captureError: readonly(ref<string | null>(null)),
				async startCapture(onTick: (frame: AudioFrame) => void, options?: { targetHz?: number }) {
					capture.onTick = onTick
					capture.options = options
					capture.starts++
					isCapturing.value = true
				},
				stopCapture() {
					capture.onTick = null
					capture.stops++
					isCapturing.value = false
				},
				setTarget(hz: number) {
					capture.targets.push(hz)
				},
			}
		},
	}
})

const TICK_MS = 16
const preset = (id: string) => PRESET_TUNINGS.find((t) => t.id === id) as TuningPreset
const GUITAR = preset('std6')
const BASS = PRESET_TUNINGS.find((t) => t.category === 'bass') as TuningPreset
const E2 = GUITAR.tuning[0].frequency
const A2 = GUITAR.tuning[1].frequency

/** A clean, loud frame at `hz` shifted by `cents` (its fundamental and octave agree). */
const note = (
	hz: number,
	cents = 0,
	clarity = 0.98,
	{ share = 0.6, spread = 0.2 }: { share?: number; spread?: number } = {},
): AudioFrame => ({
	pitch: hz * 2 ** (cents / 1200),
	clarity,
	fundamentalShare: share,
	harmonicSpread: spread,
	rms: 0.1,
})
/** What the capture sends in silence */
const SILENCE: AudioFrame = {
	pitch: 0,
	clarity: 0,
	fundamentalShare: 0,
	harmonicSpread: Infinity,
	rms: 0.0005,
}

/** Feed the same frame every 16 ms for `ms`, letting Vue's watchers run between ticks. */
async function feed(frame: AudioFrame, ms: number) {
	for (let t = 0; t < ms; t += TICK_MS) {
		await vi.advanceTimersByTimeAsync(TICK_MS)
		capture.onTick?.(frame)
		await nextTick()
	}
}

async function setup(tuning: TuningPreset = GUITAR) {
	const active = ref(tuning)
	const tuner = useTuner(active)
	await tuner.start()
	return { active, tuner }
}

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance', 'Date'] })
	vi.spyOn(console, 'log').mockImplementation(() => {})
	Object.assign(capture, { onTick: null, options: undefined, targets: [], starts: 0, stops: 0 })
})

afterEach(() => {
	vi.useRealTimers()
	vi.restoreAllMocks()
})

describe('start', () => {
	it('starts on the first (lowest) string, nothing tuned yet', async () => {
		const { tuner } = await setup()
		expect(tuner.isListening.value).toBe(true)
		expect(tuner.lockedStringIndex.value).toBe(0)
		expect(tuner.tunedStrings.value.size).toBe(0)
	})

	it('aims the analysis at that string', async () => {
		await setup(GUITAR)
		expect(capture.options?.targetHz).toBeCloseTo(E2, 6)
		await setup(BASS)
		expect(capture.options?.targetHz).toBeCloseTo(BASS.tuning[0].frequency, 6)
	})
})

describe('a string held in tune', () => {
	it('fills the stability ring, then confirms the string after 1 s (guitar)', async () => {
		const { tuner } = await setup()
		await feed(note(E2), 900)
		expect(tuner.tunedStrings.value.has(0)).toBe(false)
		expect(tuner.stabilityProgress.value).toBeGreaterThan(0.8)
		expect(tuner.hint.value).toBe('in-range')

		await feed(note(E2), 200)
		expect(tuner.tunedStrings.value.has(0)).toBe(true)
		expect(tuner.lockedStringIndex.value).toBe(1)
	})

	it('counts within ±3 cents as in tune', async () => {
		const sharp = await setup()
		await feed(note(E2, 2.5), 1200)
		expect(sharp.tuner.tunedStrings.value.has(0)).toBe(true)

		const flat = await setup()
		await feed(note(E2, -2.5), 1200)
		expect(flat.tuner.tunedStrings.value.has(0)).toBe(true)
	})

	it('5 cents off is not in tune', async () => {
		const { tuner } = await setup()
		await feed(note(E2, 5), 3000)
		expect(tuner.hint.value).toBe('too-high')
		expect(tuner.tunedStrings.value.size).toBe(0)
	})

	it('does not flicker at the edge: once in tune, up to ±4 cents still is', async () => {
		const { tuner } = await setup()
		await feed(note(E2), 300)
		await feed(note(E2, 3.6), 300)
		expect(tuner.hint.value).toBe('in-range')

		await feed(note(E2, 4.6), 300)
		expect(tuner.hint.value).toBe('too-high')
	})

	it('shows the frequency it hears, in Hz with one decimal, and the cents on the needle', async () => {
		const { tuner } = await setup()
		await feed(note(E2), 100)
		expect(tuner.frequency.value).toBe(82.4)
		expect(tuner.cents.value).toBe(0)

		const fine = await setup()
		await feed(note(E2, 1.37), 300)
		expect(fine.tuner.needleCents.value).toBeCloseTo(1.37, 2)
		expect(fine.tuner.cents.value).toBe(1)
	})
})

describe('a string out of tune', () => {
	it('30 cents sharp: says "tune down" and never confirms', async () => {
		const { tuner } = await setup()
		await feed(note(E2, 30), 3000)
		expect(tuner.hint.value).toBe('too-high')
		expect(tuner.cents.value).toBe(30)
		expect(tuner.tunedStrings.value.size).toBe(0)
	})

	it('30 cents flat: says "tune up" and never confirms', async () => {
		const { tuner } = await setup()
		await feed(note(E2, -30), 3000)
		expect(tuner.hint.value).toBe('too-low')
		expect(tuner.tunedStrings.value.size).toBe(0)
	})

	it('far off, up to a fifth: the direction to turn, no stability progress', async () => {
		const { tuner } = await setup()
		await feed(note(E2, -400), 500)
		expect(tuner.hint.value).toBe('too-low')
		expect(tuner.cents.value).toBe(-400)
		expect(tuner.stabilityProgress.value).toBe(0)

		const fresh = await setup()
		await feed(note(E2, 650), 500)
		expect(fresh.tuner.hint.value).toBe('too-high')
	})

	it('beyond a fifth below is another note: nothing is shown', async () => {
		const { tuner } = await setup()
		await feed(note(E2, -900), 500)
		expect(tuner.hint.value).toBeNull()
		expect(tuner.frequency.value).toBeNull()
	})

	it('confirms once the string is brought back into tune', async () => {
		const { tuner } = await setup()
		await feed(note(E2, 30), 1500)
		await feed(note(E2, 15), 500)
		await feed(note(E2), 2500)
		expect(tuner.tunedStrings.value.has(0)).toBe(true)
	})

	it('a string that hovered just off needs its full second in tune once it comes in', async () => {
		const { tuner } = await setup()
		await feed(note(E2, 6), 2000)
		await feed(note(E2), 600)
		expect(tuner.tunedStrings.value.has(0)).toBe(false)

		await feed(note(E2), 600)
		expect(tuner.tunedStrings.value.has(0)).toBe(true)
	})
})

describe('noisy readings', () => {
	it('ignores frames below the clarity gate', async () => {
		const { tuner } = await setup()
		await feed(note(E2, 0, 0.5), 500)
		expect(tuner.frequency.value).toBeNull()
		expect(tuner.hint.value).toBeNull()
	})

	it('a less clear, noisy frame carries on a reading, but cannot start one', async () => {
		// Guitar: clarity 0.85 to start, 0.75 to carry on; noise sets the harmonics apart
		const noisy = { spread: 6 }
		const fresh = await setup()
		await feed(note(E2, 0, 0.8, noisy), 300)
		expect(fresh.tuner.frequency.value).toBeNull()

		const going = await setup()
		await feed(note(E2, 0, 0.98), 200)
		await feed(note(E2, 0, 0.8, noisy), 600)
		expect(going.tuner.frequency.value).toBe(82.4)
	})

	it('another string ringing as loud: a less clear sound still reads if its harmonics agree', async () => {
		const { tuner } = await setup()
		await feed(note(E2, 1.5, 0.6, { spread: 0.4 }), 500)
		expect(tuner.hint.value).toBe('in-range')
		expect(tuner.needleCents.value).toBeCloseTo(1.5, 1)

		await feed(note(E2, 1.5, 0.6, { spread: 0.4 }), 800)
		expect(tuner.tunedStrings.value.has(0)).toBe(true)
	})

	it('below 0.55 clarity nothing reads, however well the harmonics agree', async () => {
		const { tuner } = await setup()
		await feed(note(E2, 0, 0.5, { spread: 0.1 }), 1000)
		expect(tuner.frequency.value).toBeNull()
	})

	it('the needle trusts readings less, and moves more slowly, when their harmonics disagree', async () => {
		const agree = await setup()
		await feed(note(E2), 300)
		await feed(note(E2, 2.5, 0.98, { spread: 0.2 }), 200)
		const agreeing = agree.tuner.needleCents.value as number

		const disagree = await setup()
		await feed(note(E2), 300)
		await feed(note(E2, 2.5, 0.98, { spread: 6 }), 200)
		const disagreeing = disagree.tuner.needleCents.value as number

		expect(agreeing).toBeGreaterThan(2)
		expect(disagreeing).toBeLessThan(1)
	})

	it('one wild frame does not move the needle', async () => {
		const { tuner } = await setup()
		await feed(note(E2, 1), 400)
		capture.onTick?.(note(E2, 45))
		await feed(note(E2, 1), 100)
		expect(tuner.needleCents.value).toBeCloseTo(1, 1)
	})

	it('reads the 2nd harmonic of the low string as its fundamental (octave fold)', async () => {
		const { tuner } = await setup()
		await feed(note(E2 * 2), 300)
		expect(tuner.frequency.value).toBe(82.4)
		expect(tuner.hint.value).toBe('in-range')

		await feed(note(E2 * 2), 900)
		expect(tuner.tunedStrings.value.has(0)).toBe(true)
	})

	it('ignores a pitch with nothing at its fundamental (other strings adding up to it)', async () => {
		const { tuner } = await setup()
		await feed(note(E2, -2, 0.99, { share: 0.001 }), 1500)
		expect(tuner.hint.value).toBeNull()
		expect(tuner.tunedStrings.value.size).toBe(0)
	})

	it('keeps the reading through a 500 ms unclear tail, then clears it but leaves the needle', async () => {
		const { tuner } = await setup()
		await feed(note(E2, 5), 300)
		await feed(note(E2, 0, 0.3), 300)
		expect(tuner.frequency.value).not.toBeNull()

		await feed(note(E2, 0, 0.3), 400)
		expect(tuner.frequency.value).toBeNull()
		expect(tuner.hint.value).toBeNull()
		expect(tuner.stabilityProgress.value).toBe(0)
		expect(tuner.needleCents.value).not.toBeNull()
	})
})

describe('silence', () => {
	it('blanks the reading 500 ms after the last note, keeping the needle', async () => {
		const { tuner } = await setup()
		await feed(note(E2, 2), 600)
		expect(tuner.hint.value).toBe('in-range')

		await feed(SILENCE, 450)
		expect(tuner.hint.value).toBe('in-range')

		await feed(SILENCE, 100)
		expect(tuner.hint.value).toBeNull()
		expect(tuner.frequency.value).toBeNull()
		expect(tuner.stabilityProgress.value).toBe(0)
		expect(tuner.needleCents.value).not.toBeNull()
	})

	it('shows the reading again with the next note', async () => {
		const { tuner } = await setup()
		await feed(note(E2), 300)
		await feed(SILENCE, 800)
		expect(tuner.frequency.value).toBeNull()

		await feed(note(E2), 100)
		expect(tuner.frequency.value).toBe(82.4)
	})
})

describe('other strings', () => {
	it('ignores a tuned string still ringing', async () => {
		const { tuner } = await setup()
		await feed(note(E2), 1200)
		expect(tuner.lockedStringIndex.value).toBe(1)

		await feed(note(E2), 1000) // E2 rings on while the tuner waits for A2
		expect(tuner.hint.value).toBeNull()
		expect(tuner.frequency.value).toBeNull()
	})

	it("shows an untuned string's note as it is, without confirming it", async () => {
		const { tuner } = await setup()
		await feed(note(A2), 1500) // A2 while waiting for E2: the player is on the wrong string
		expect(tuner.hint.value).toBe('too-high')
		expect(tuner.tunedStrings.value.size).toBe(0)
		expect(tuner.lockedStringIndex.value).toBe(0)
	})
})

describe('moving through the strings', () => {
	it('after the last string: "all in tune", then stops by itself 2 s later', async () => {
		const { tuner } = await setup()
		for (const s of GUITAR.tuning) await feed(note(s.frequency), 1200)
		expect(tuner.allTuned.value).toBe(true)
		expect(tuner.tunedStrings.value.size).toBe(6)

		await vi.advanceTimersByTimeAsync(2000)
		expect(capture.stops).toBe(1)
		expect(tuner.isListening.value).toBe(false)
		expect(tuner.allTuned.value).toBe(false)
	})

	it('choosing a tuned string un-marks it so it is checked again', async () => {
		const { tuner } = await setup()
		await feed(note(E2), 1200)
		expect(tuner.tunedStrings.value.has(0)).toBe(true)

		tuner.selectString(0)
		expect(tuner.tunedStrings.value.has(0)).toBe(false)
		expect(tuner.lockedStringIndex.value).toBe(0)
		expect(tuner.stabilityProgress.value).toBe(0)
	})

	it('choosing a string once all are in tune keeps listening for it', async () => {
		const { tuner } = await setup()
		for (const s of GUITAR.tuning) await feed(note(s.frequency), 1200)
		tuner.selectString(2)
		expect(tuner.allTuned.value).toBe(false)

		await vi.advanceTimersByTimeAsync(2500)
		expect(tuner.isListening.value).toBe(true)
		expect(tuner.lockedStringIndex.value).toBe(2)
	})

	it('aims the analysis at each string in turn', async () => {
		await setup()
		for (const s of GUITAR.tuning) await feed(note(s.frequency), 1200)
		expect(capture.targets.slice(-6)).toEqual(GUITAR.tuning.map((s) => s.frequency))
	})
})

describe('changing tuning', () => {
	it('while listening: carries on, from the first string of the new tuning', async () => {
		const { active, tuner } = await setup(GUITAR)
		await feed(note(E2), 1200)
		active.value = BASS
		await nextTick()
		expect(capture.stops).toBe(0)
		expect(tuner.isListening.value).toBe(true)
		expect(tuner.lockedStringIndex.value).toBe(0)
		expect(tuner.tunedStrings.value.size).toBe(0)
		expect(capture.targets.at(-1)).toBeCloseTo(BASS.tuning[0].frequency, 6)
	})

	it('to another reference pitch: aims at the calibrated strings and reads against them', async () => {
		const { active, tuner } = await setup(GUITAR)
		await feed(note(E2), 1200)
		active.value = calibrateTuning(GUITAR, 445)
		await nextTick()
		expect(tuner.isListening.value).toBe(true)
		expect(tuner.lockedStringIndex.value).toBe(0)
		expect(tuner.tunedStrings.value.size).toBe(0)
		const E2at445 = (E2 * 445) / 440
		expect(capture.targets.at(-1)).toBeCloseTo(E2at445, 6)

		await feed(note(E2), 1000) // still tuned for A4 = 440 Hz
		expect(tuner.hint.value).toBe('too-low')
		expect(tuner.needleCents.value).toBeCloseTo(1200 * Math.log2(440 / 445), 1) // −19.6¢

		await feed(note(E2at445), 1500)
		expect(tuner.tunedStrings.value.has(0)).toBe(true)
		expect(capture.targets.at(-1)).toBeCloseTo((A2 * 445) / 440, 6)
	})

	it('with the new instrument settings (bass: 1.2 s in tune)', async () => {
		const { active, tuner } = await setup(GUITAR)
		active.value = BASS
		await nextTick()
		const E1 = BASS.tuning[0].frequency
		await feed(note(E1), 1100)
		expect(tuner.tunedStrings.value.size).toBe(0)
		await feed(note(E1), 200)
		expect(tuner.tunedStrings.value.has(0)).toBe(true)
	})

	it('while stopped: shows the first string of the new tuning', async () => {
		const { active, tuner } = await setup(preset('bass_std5'))
		await feed(note(preset('bass_std5').tuning[0].frequency), 1300)
		tuner.stop()
		active.value = GUITAR
		await nextTick()
		expect(tuner.lockedStringIndex.value).toBe(0)
		expect(tuner.tunedStrings.value.size).toBe(0)
	})
})
