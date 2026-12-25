/**
 * The whole audio chain with a virtual instrument instead of a microphone: the real
 * useAudioCapture (noise gate, pitch detector), the real useTuner and tuning engine, and a fake
 * Web Audio API that plays synthetic plucked strings (see src/test/virtualInstrument.ts).
 * Nothing of the app is mocked except the browser.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { PRESET_TUNINGS, type TuningPreset } from '../data/tunings'
import {
	installFakeAudio,
	type InstrumentOptions,
	type PluckOptions,
	VirtualInstrument,
} from '../test/virtualInstrument'
import { useTuner } from './useTuner'

const preset = (id: string) => PRESET_TUNINGS.find((t) => t.id === id) as TuningPreset

interface Player {
	/** Cents off for this string on its n-th pluck (1-based). Default: in tune */
	cents?: (stringIndex: number, pluck: number) => number
	/** How each string sounds. Default: a plucked steel string */
	sound?: (stringIndex: number) => PluckOptions
	/** Give up after this many plucks in all */
	maxPlucks?: number
	/** The room and the sound card */
	instrument?: InstrumentOptions
}

/**
 * A player who takes the strings from the thickest: plucks one again every 2.5 s until the tuner
 * confirms it, then waits 0.4 s and plucks the next. Earlier strings keep ringing.
 */
async function play(tuning: TuningPreset, player: Player = {}) {
	const instrument = new VirtualInstrument(player.instrument)
	installFakeAudio(instrument)
	const tuner = useTuner(ref(tuning))
	await tuner.start()

	const hints = new Map<number, Set<string>>()
	const plucksPerString = new Map<number, number>()
	/** The needle (cents) on each string the moment before it was confirmed */
	const confirmedAt = new Map<number, number>()
	let plucks = 0
	const started = performance.now()

	while (!tuner.allTuned.value && plucks < (player.maxPlucks ?? 24)) {
		const index = tuning.tuning.findIndex((_, i) => !tuner.tunedStrings.value.has(i))
		const n = (plucksPerString.get(index) ?? 0) + 1
		plucksPerString.set(index, n)
		const cents = player.cents?.(index, n) ?? 0
		instrument.pluck(tuning.tuning[index].frequency * 2 ** (cents / 1200), player.sound?.(index))
		plucks++

		let needle: number | null = null
		for (let t = 0; t < 2500; t += 20) {
			await vi.advanceTimersByTimeAsync(20)
			if (tuner.hint.value && tuner.stringIndex.value === index) {
				if (!hints.has(index)) hints.set(index, new Set())
				hints.get(index)?.add(tuner.hint.value)
			}
			if (tuner.tunedStrings.value.has(index)) {
				if (needle !== null) confirmedAt.set(index, needle)
				await vi.advanceTimersByTimeAsync(400)
				break
			}
			needle = tuner.needleCents.value
		}
	}
	return {
		tuner,
		instrument,
		plucks,
		plucksPerString,
		hints,
		confirmedAt,
		seconds: (performance.now() - started) / 1000,
	}
}

/** Listen to string `index` alone: the needle every 20 ms for `ms` after plucking it `cents` off */
async function listen(
	tuning: TuningPreset,
	index: number,
	cents: number,
	ms: number,
	sound: PluckOptions = {},
	room: InstrumentOptions = {},
) {
	const instrument = new VirtualInstrument(room)
	installFakeAudio(instrument)
	const tuner = useTuner(ref(tuning))
	await tuner.start()
	instrument.pluck(tuning.tuning[index].frequency * 2 ** (cents / 1200), sound)
	const needle: (number | null)[] = []
	for (let t = 0; t < ms; t += 20) {
		await vi.advanceTimersByTimeAsync(20)
		needle.push(tuner.needleCents.value)
	}
	vi.unstubAllGlobals()
	return { tuner, needle }
}

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance', 'Date'] })
	vi.spyOn(console, 'log').mockImplementation(() => {})
})

afterEach(() => {
	vi.useRealTimers()
	vi.unstubAllGlobals()
	vi.restoreAllMocks()
})

describe('every string in tune is confirmed, one or two plucks each', () => {
	const instruments: [id: string, name: string, sound: PluckOptions][] = [
		['std6', 'guitar, standard', {}],
		['dropd', 'guitar, drop D', {}],
		['bass_std4', 'bass, 4 strings', { decay: 2 }],
		['bass_std5', 'bass, 5 strings (low B, 31 Hz)', { decay: 2 }],
		['uke_std', 'ukulele, re-entrant G', { decay: 0.6, harmonics: [1, 0.3, 0.12, 0.05] }],
		[
			'violin_std',
			'violin, bowed for 2 s',
			{ decay: 30, duration: 2, harmonics: [1, 0.5, 0.33, 0.25, 0.2, 0.17], amplitude: 0.15 },
		],
	]
	it.each(instruments)(
		'%s (%s)',
		async (id, _name, sound) => {
			const tuning = preset(id)
			const session = await play(tuning, { sound: () => sound })
			expect(session.tuner.allTuned.value).toBe(true)
			for (let i = 0; i < tuning.tuning.length; i++) {
				expect(session.plucksPerString.get(i), `string ${i + 1} plucks`).toBeLessThanOrEqual(2)
			}
		},
		30_000,
	)
})

describe('a string out of tune', () => {
	const guitar = preset('std6')

	it('25 cents sharp: "tune down", never confirmed', async () => {
		const session = await play(guitar, { cents: () => 25, maxPlucks: 3 })
		expect(session.tuner.tunedStrings.value.size).toBe(0)
		expect(session.hints.get(0)).toContain('too-high')
		expect(session.hints.get(0)).not.toContain('in-range')
	}, 30_000)

	it('25 cents flat: "tune up", never confirmed', async () => {
		const session = await play(guitar, { cents: () => -25, maxPlucks: 3 })
		expect(session.tuner.tunedStrings.value.size).toBe(0)
		expect(session.hints.get(0)).toContain('too-low')
	}, 30_000)

	it('a whole tone flat (low E tuned to D): "tune up", never confirmed', async () => {
		const session = await play(guitar, { cents: () => -200, maxPlucks: 3 })
		expect(session.tuner.tunedStrings.value.size).toBe(0)
		expect(session.hints.get(0)).toContain('too-low')
	}, 30_000)

	it('confirmed once the player brings it into tune', async () => {
		const session = await play(guitar, {
			cents: (string, pluck) => (string === 0 ? [30, 12, 0][Math.min(pluck, 3) - 1] : 0),
		})
		expect(session.hints.get(0)).toContain('too-high')
		expect(session.tuner.allTuned.value).toBe(true)
		expect(session.plucksPerString.get(0)).toBeGreaterThanOrEqual(3)
	}, 30_000)
})

describe('silence', () => {
	it('clears the reading and the ring within a second after the string stops', async () => {
		const guitar = preset('std6')
		const instrument = new VirtualInstrument()
		installFakeAudio(instrument)
		const tuner = useTuner(ref(guitar))
		await tuner.start()

		instrument.pluck(guitar.tuning[0].frequency, { duration: 0.6 })
		await vi.advanceTimersByTimeAsync(600)
		expect(tuner.hint.value).toBe('in-range')

		await vi.advanceTimersByTimeAsync(1000)
		expect(tuner.hint.value).toBeNull()
		expect(tuner.stabilityProgress.value).toBe(0)
	})
})

describe('a phone microphone that barely hears the low fundamentals', () => {
	it('still confirms every guitar string when the 2nd harmonic is 4× the fundamental', async () => {
		const weakFundamental = [0.25, 1, 0.6, 0.4, 0.25, 0.15]
		const session = await play(preset('std6'), { sound: () => ({ harmonics: weakFundamental }) })
		expect(session.tuner.allTuned.value).toBe(true)
	}, 30_000)
})

describe('accuracy', () => {
	const guitar = preset('std6')

	it('reads every guitar string to a tenth of a cent, within a quarter second', async () => {
		for (let index = 0; index < 6; index++) {
			for (const cents of [-23.7, -6.2, 1.3, 14.9]) {
				const { needle } = await listen(guitar, index, cents, 1000)
				const label = `${guitar.tuning[index].note}${guitar.tuning[index].octave} ${cents}¢`
				// Within a cent 250 ms after the pluck, within a tenth of a cent from 450 ms on
				expect(Math.abs((needle[12] ?? NaN) - cents), label).toBeLessThan(1)
				for (const v of needle.slice(22))
					expect(Math.abs((v ?? NaN) - cents), label).toBeLessThan(0.1)
			}
		}
	}, 60_000)

	it('a string 5 cents sharp is never passed, even with the string below it still ringing', async () => {
		// A period method alone reads the blend of the two strings several cents flat, and would
		// pass a string that is really 5 cents sharp
		const session = await play(guitar, {
			cents: (string) => (string === 0 ? 0 : 5),
			maxPlucks: 3,
		})
		expect(session.tuner.tunedStrings.value.has(0)).toBe(true)
		expect(session.tuner.tunedStrings.value.has(1)).toBe(false)
		expect(session.hints.get(1)).toContain('too-high')
		expect(session.hints.get(1)).not.toContain('in-range')
	}, 30_000)

	it('every string is confirmed within a cent of its true pitch, earlier strings ringing on', async () => {
		const session = await play(guitar, { cents: () => 1.5 })
		expect(session.tuner.allTuned.value).toBe(true)
		for (let i = 0; i < 6; i++) {
			expect(Math.abs((session.confirmedAt.get(i) ?? NaN) - 1.5), `string ${i + 1}`).toBeLessThan(1)
		}
	}, 30_000)

	it('reads a bass through a phone microphone that barely hears its fundamentals', async () => {
		const bass = preset('bass_std5')
		const phone = [0.056, 0.125, 0.167, 0.18, 0.17, 0.12, 0.1, 0.08]
		for (let index = 0; index < bass.tuning.length; index++) {
			const { needle } = await listen(bass, index, -12.4, 1600, { decay: 2, harmonics: phone })
			for (const v of needle.slice(40)) expect(Math.abs((v ?? NaN) + 12.4)).toBeLessThan(0.2)
		}
	}, 60_000)
})

describe('rooms, instruments and sound cards', () => {
	it('an unplugged electric guitar, 30 dB quieter', async () => {
		const session = await play(preset('std6'), { sound: () => ({ amplitude: 0.01 }) })
		expect(session.tuner.allTuned.value).toBe(true)
	}, 30_000)

	it('a noisy room, the noise louder than the decaying strings', async () => {
		const session = await play(preset('std6'), {
			instrument: { noise: 0.06 },
			cents: () => 1,
		})
		expect(session.tuner.allTuned.value).toBe(true)
		for (let i = 0; i < 6; i++) {
			expect(Math.abs((session.confirmedAt.get(i) ?? NaN) - 1), `string ${i + 1}`).toBeLessThan(1)
		}
	}, 30_000)

	it('a sound card at 44.1 kHz', async () => {
		const session = await play(preset('std6'), { instrument: { sampleRate: 44100 } })
		expect(session.tuner.allTuned.value).toBe(true)
	}, 30_000)

	it('stiff strings (inharmonic partials)', async () => {
		const session = await play(preset('std6'), {
			sound: () => ({ inharmonicity: 1e-4 }),
			cents: () => 0,
		})
		expect(session.tuner.allTuned.value).toBe(true)
		for (let i = 0; i < 6; i++) {
			expect(Math.abs(session.confirmedAt.get(i) ?? NaN), `string ${i + 1}`).toBeLessThan(1)
		}
	}, 30_000)
})

describe('other strings ringing', () => {
	it('B and high E ringing make up no low E: locking it, nothing is read until it is plucked', async () => {
		const guitar = preset('std6')
		const instrument = new VirtualInstrument()
		installFakeAudio(instrument)
		const tuner = useTuner(ref(guitar))
		await tuner.start()
		instrument.pluck(guitar.tuning[4].frequency)
		instrument.pluck(guitar.tuning[5].frequency)
		tuner.toggleLock(0)
		const hints = new Set<string | null>()
		for (let t = 0; t < 3000; t += 20) {
			await vi.advanceTimersByTimeAsync(20)
			hints.add(tuner.hint.value)
		}
		expect([...hints]).toEqual([null])
		expect(tuner.tunedStrings.value.size).toBe(0)
	}, 30_000)
})

describe('turning a peg', () => {
	it('the needle follows a string glided from 40 cents flat to 40 sharp, at most 250 ms behind', async () => {
		const guitar = preset('std6')
		for (let index = 0; index < 6; index++) {
			const { needle } = await listen(guitar, index, -40, 2000, { centsPerSecond: 40, decay: 4 })
			needle.forEach((v, i) => {
				const t = (i + 1) * 0.02
				if (t < 0.6) return
				const lag = -40 + 40 * t - (v ?? NaN)
				// At 40 ¢/s, 250 ms behind is 10 cents behind
				expect(lag, `string ${index + 1} at ${t.toFixed(2)} s`).toBeLessThan(10)
				expect(lag, `string ${index + 1} at ${t.toFixed(2)} s`).toBeGreaterThan(0)
			})
		}
	}, 60_000)
})
