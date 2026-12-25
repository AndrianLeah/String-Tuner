/**
 * The tuning engine, fed frame by frame. useAudioCapture is replaced by a stand-in that hands
 * useTuner's tick callback to the test, so each frame (pitch, clarity, share, spread, onset) is
 * chosen here and time only moves when the test moves it (fake timers, performance.now
 * included).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import { calibrateTuning, PRESET_TUNINGS, type TuningPreset } from '../data/tunings'
import type { PitchRange } from '../tuner/pluck'
import { createTunerEngine } from '../tuner/engine'
import type { AudioFrame } from './useAudioCapture'
import { useTuner } from './useTuner'

const capture = vi.hoisted(() => ({
	onTick: null as ((frame: AudioFrame) => void) | null,
	options: undefined as { targetHz?: number; range?: PitchRange } | undefined,
	targets: [] as number[],
	ranges: [] as PitchRange[],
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
				async startCapture(
					onTick: (frame: AudioFrame) => void,
					options?: { targetHz?: number; range?: PitchRange },
				) {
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
				setRange(range: PitchRange) {
					capture.ranges.push(range)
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
	onset: null,
})
/** What the capture sends in silence */
const SILENCE: AudioFrame = {
	pitch: 0,
	clarity: 0,
	fundamentalShare: 0,
	harmonicSpread: Infinity,
	rms: 0.0005,
	onset: null,
}

/** Feed the same frame every 16 ms for `ms`, letting Vue's watchers run between ticks. */
async function feed(frame: AudioFrame, ms: number) {
	for (let t = 0; t < ms; t += TICK_MS) {
		await vi.advanceTimersByTimeAsync(TICK_MS)
		capture.onTick?.(frame)
		await nextTick()
	}
}

/** A note starts at `hz`: what the capture sends when it hears a string plucked */
function pluck(hz: number) {
	capture.onTick?.({ ...SILENCE, onset: hz })
}

/** A tuner listening, its first string just plucked (or nothing yet, with `quiet`) */
async function setup(tuning: TuningPreset = GUITAR, { quiet = false } = {}) {
	const active = ref(tuning)
	const tuner = useTuner(active)
	await tuner.start()
	if (!quiet) pluck(tuning.tuning[0].frequency)
	return { active, tuner }
}

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance', 'Date'] })
	vi.spyOn(console, 'log').mockImplementation(() => {})
	Object.assign(capture, {
		onTick: null,
		options: undefined,
		targets: [],
		ranges: [],
		starts: 0,
		stops: 0,
	})
})

afterEach(() => {
	vi.useRealTimers()
	vi.restoreAllMocks()
})

describe('start', () => {
	it('waits for any string: none being read, none locked, none tuned', async () => {
		const { tuner } = await setup(GUITAR, { quiet: true })
		expect(tuner.isListening.value).toBe(true)
		expect(tuner.stringIndex.value).toBeNull()
		expect(tuner.lockedIndex.value).toBeNull()
		expect(tuner.tunedStrings.value.size).toBe(0)
	})

	it('listens for notes from a fourth below the lowest string to a fourth above the highest', async () => {
		await setup(GUITAR, { quiet: true })
		expect(capture.options?.range?.lowHz).toBeCloseTo(E2 * 2 ** (-500 / 1200), 6)
		expect(capture.options?.range?.highHz).toBeCloseTo(
			GUITAR.tuning[5].frequency * 2 ** (500 / 1200),
			6,
		)
	})

	it('reads nothing before a note starts, whatever is ringing', async () => {
		const { tuner } = await setup(GUITAR, { quiet: true })
		await feed(note(E2), 1500)
		expect(tuner.hint.value).toBeNull()
		expect(tuner.tunedStrings.value.size).toBe(0)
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
		expect(tuner.stringIndex.value).toBe(0)
	})

	it('needs three readings before it says anything', async () => {
		const { tuner } = await setup()
		await feed(note(E2, 8), 32)
		expect(tuner.hint.value).toBeNull()
		await feed(note(E2, 8), 16)
		expect(tuner.hint.value).toBe('too-high')
	})

	it('plucked again: the last reading stays until the new one, the ring empties at once', async () => {
		const { tuner } = await setup()
		await feed(note(E2, 2), 600)
		expect(tuner.stabilityProgress.value).toBeGreaterThan(0.4)
		pluck(E2)
		expect(tuner.stabilityProgress.value).toBe(0)
		expect(tuner.cents.value).toBe(2)
		await feed(SILENCE, 300)
		expect(tuner.cents.value).toBe(2)
		await feed(note(E2, -6), 64)
		expect(tuner.cents.value).toBe(-6)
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

it.each([
	[1, 0.9, 1.4, 2.2],
	[5, 4.8, 5.6, 6.3],
])(
	'with a tolerance of ±%i cents: in at %f, still in at %f, out at %f',
	(cents, enter, stay, out) => {
		const log = { add() {}, clear() {}, print() {} }
		const engine = createTunerEngine(GUITAR, { log, onAllTuned() {} })
		engine.setTolerance(cents)
		engine.process({ ...SILENCE, onset: E2 }, 0)
		let now = 0
		const hintAt = (offset: number) => {
			for (let i = 0; i < 30; i++) engine.process(note(E2, offset), (now += 16))
			return engine.display.hint
		}
		expect(hintAt(stay)).toBe('too-high')
		expect(hintAt(enter)).toBe('in-range')
		expect(hintAt(stay)).toBe('in-range')
		expect(hintAt(out)).toBe('too-high')
	},
)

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

	it('locked and far off, up to a fifth: the direction to turn, no stability progress', async () => {
		const { tuner } = await setup(GUITAR, { quiet: true })
		tuner.toggleLock(0)
		await feed(note(E2, -400), 500)
		expect(tuner.hint.value).toBe('too-low')
		expect(tuner.cents.value).toBe(-400)
		expect(tuner.stabilityProgress.value).toBe(0)

		const fresh = await setup(GUITAR, { quiet: true })
		fresh.tuner.toggleLock(0)
		await feed(note(E2, 650), 500)
		expect(fresh.tuner.hint.value).toBe('too-high')
	})

	it('beyond a fifth below is another note: nothing is shown', async () => {
		const { tuner } = await setup(GUITAR, { quiet: true })
		tuner.toggleLock(0)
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
		await feed(note(E2), 900)
		expect(tuner.tunedStrings.value.has(0)).toBe(false)

		// …counted from when it is seen to have stopped coming down (0.4 s)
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
	it('a note on another string moves the reading there, with nothing shown until it is read', async () => {
		const { tuner } = await setup()
		await feed(note(E2, 10), 500)
		pluck(A2)
		expect(tuner.stringIndex.value).toBe(1)
		expect(tuner.hint.value).toBeNull()
		expect(tuner.needleCents.value).toBeNull()

		await feed(note(A2), 1200)
		expect([...tuner.tunedStrings.value]).toEqual([1])
	})

	it('ignores a pitch that jumps to another string without a new note: that one was ringing', async () => {
		const { tuner } = await setup()
		pluck(A2)
		await feed(note(A2, 10), 500)
		await feed(note(E2), 1500)
		expect(tuner.stringIndex.value).toBe(1)
		expect(tuner.hint.value).toBeNull()
		expect(tuner.tunedStrings.value.size).toBe(0)
	})
})

/** Pluck every guitar string in tune, each until it is confirmed */
async function tuneAll() {
	for (const s of GUITAR.tuning) {
		pluck(s.frequency)
		await feed(note(s.frequency), 1200)
	}
}

describe('moving through the strings', () => {
	it('after the last string: "all in tune", then stops by itself 2 s later', async () => {
		const { tuner } = await setup()
		await tuneAll()
		expect(tuner.allTuned.value).toBe(true)
		expect(tuner.tunedStrings.value.size).toBe(6)

		await vi.advanceTimersByTimeAsync(2000)
		expect(capture.stops).toBe(1)
		expect(tuner.isListening.value).toBe(false)
		expect(tuner.allTuned.value).toBe(false)
	})

	it('a tuned string keeps its mark until it has been out of tune for as long as it takes to tick', async () => {
		const { tuner } = await setup()
		await feed(note(E2), 1200)
		await feed(note(E2, 12), 900)
		expect(tuner.hint.value).toBe('too-high')
		expect(tuner.tunedStrings.value.has(0)).toBe(true)
		await feed(note(E2, 12), 200)
		expect(tuner.tunedStrings.value.has(0)).toBe(false)
	})

	it('locking a string once all are in tune keeps listening for it', async () => {
		const { tuner } = await setup()
		await tuneAll()
		tuner.toggleLock(2)
		expect(tuner.allTuned.value).toBe(false)

		await vi.advanceTimersByTimeAsync(2500)
		expect(tuner.isListening.value).toBe(true)
		expect(tuner.stringIndex.value).toBe(2)
	})

	it('aims the analysis at each string as it is plucked', async () => {
		await setup()
		const order = [3, 5, 1]
		for (const i of order) pluck(GUITAR.tuning[i].frequency)
		expect(capture.targets.slice(-3)).toEqual(order.map((i) => GUITAR.tuning[i].frequency))
	})
})

describe('changing tuning', () => {
	it('while listening: carries on, waiting for any string of the new tuning', async () => {
		const { active, tuner } = await setup(GUITAR)
		await feed(note(E2), 1200)
		active.value = BASS
		await nextTick()
		expect(capture.stops).toBe(0)
		expect(tuner.isListening.value).toBe(true)
		expect(tuner.stringIndex.value).toBeNull()
		expect(tuner.tunedStrings.value.size).toBe(0)
		expect(capture.ranges.at(-1)?.lowHz).toBeCloseTo(
			BASS.tuning[0].frequency * 2 ** (-500 / 1200),
			6,
		)
		expect(capture.targets.at(-1)).toBeCloseTo(BASS.tuning[0].frequency, 6)
	})

	it('to another reference pitch: aims at the calibrated strings and reads against them', async () => {
		const { active, tuner } = await setup(GUITAR)
		await feed(note(E2), 1200)
		active.value = calibrateTuning(GUITAR, 445)
		await nextTick()
		expect(tuner.isListening.value).toBe(true)
		expect(tuner.tunedStrings.value.size).toBe(0)
		const E2at445 = (E2 * 445) / 440
		expect(capture.targets.at(-1)).toBeCloseTo(E2at445, 6)

		pluck(E2)
		await feed(note(E2), 1000) // still tuned for A4 = 440 Hz
		expect(tuner.hint.value).toBe('too-low')
		expect(tuner.needleCents.value).toBeCloseTo(1200 * Math.log2(440 / 445), 1) // −19.6¢

		await feed(note(E2at445), 1500)
		expect(tuner.tunedStrings.value.has(0)).toBe(true)
	})

	it('with the new instrument settings (bass: 1.2 s in tune)', async () => {
		const { active, tuner } = await setup(GUITAR)
		active.value = BASS
		await nextTick()
		const E1 = BASS.tuning[0].frequency
		pluck(E1)
		await feed(note(E1), 1100)
		expect(tuner.tunedStrings.value.size).toBe(0)
		await feed(note(E1), 200)
		expect(tuner.tunedStrings.value.has(0)).toBe(true)
	})

	it('while stopped: back to no string at all', async () => {
		const { active, tuner } = await setup(preset('bass_std5'))
		await feed(note(preset('bass_std5').tuning[0].frequency), 1300)
		tuner.stop()
		active.value = GUITAR
		await nextTick()
		expect(tuner.stringIndex.value).toBeNull()
		expect(tuner.tunedStrings.value.size).toBe(0)
	})
})
