/**
 * Any string, in any order: which string the tuner reads, on the virtual instrument through the
 * whole chain (see virtualGuitar.test.ts for how well it reads it).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { PRESET_TUNINGS, type TuningPreset } from '../data/tunings'
import { openTuner } from '../test/session'
import type { PluckOptions } from '../test/virtualInstrument'

const preset = (id: string) => PRESET_TUNINGS.find((t) => t.id === id) as TuningPreset
const GUITAR = preset('std6')
const UKULELE = { decay: 0.6, harmonics: [1, 0.3, 0.12, 0.05] }
/** Longest a new note may take to be recognised */
const RECOGNISED_MS = 130

const unique = <T>(values: T[]) => [...new Set(values)]

function allPairs(tuning: TuningPreset) {
	const strings = tuning.tuning.map((_, i) => i)
	return strings.flatMap((a) => strings.filter((b) => b !== a).map((b) => [a, b] as const))
}

/** Pluck `first`, and `second` 1.2 s later; what the screen shows once the second is recognised */
async function pluckAfter(
	tuning: TuningPreset,
	first: number,
	second: number,
	sound: PluckOptions & { cents?: number } = {},
) {
	const session = await openTuner(tuning)
	session.run(300)
	session.pluck(first, sound)
	session.run(1200)
	session.pluck(second, sound)
	const seen = session.run(1000).filter((s) => s.after >= RECOGNISED_MS)
	return { strings: unique(seen.map((s) => s.string)), hints: unique(seen.map((s) => s.hint)) }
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

describe.each([
	['std6', {}],
	['uke_std', UKULELE],
	['bass_std4', { decay: 2 }],
	['violin_std', { harmonics: [1, 0.5, 0.33, 0.25, 0.2, 0.17] }],
] as [string, PluckOptions][])('%s: any string while any other rings', (id, sound) => {
	it('in tune: shows the plucked one, and never says to turn a peg', async () => {
		for (const [first, second] of allPairs(preset(id))) {
			const seen = await pluckAfter(preset(id), first, second, sound)
			expect(seen.strings, `${first} > ${second}`).toEqual([second])
			expect(seen.hints, `${first} > ${second}`).not.toContain('too-high')
			expect(seen.hints, `${first} > ${second}`).not.toContain('too-low')
			expect(seen.hints, `${first} > ${second}`).toContain('in-range')
		}
	}, 30_000)

	it('40 cents flat: shows the plucked one, and says to tune up', async () => {
		for (const [first, second] of allPairs(preset(id))) {
			const seen = await pluckAfter(preset(id), first, second, { ...sound, cents: -40 })
			expect(seen.strings, `${first} > ${second}`).toEqual([second])
			expect(seen.hints, `${first} > ${second}`).toContain('too-low')
			expect(seen.hints, `${first} > ${second}`).not.toContain('too-high')
			expect(seen.hints, `${first} > ${second}`).not.toContain('in-range')
		}
	}, 30_000)
})

describe('a moment after another string, and softer', () => {
	const dadgad = PRESET_TUNINGS.find((t) => t.name === 'DADGAD') as TuningPreset
	it.each([
		['std6', preset('std6'), {}],
		['DADGAD, with two strings a tone apart', dadgad, {}],
		['uke_std, with two strings a tone apart', preset('uke_std'), UKULELE],
		['bass_std4', preset('bass_std4'), { decay: 2 }],
	] as [string, TuningPreset, PluckOptions][])(
		'%s: in tune, it is never told to turn a peg',
		async (_name, tuning, sound) => {
			const wrong: string[] = []
			for (const [first, second] of allPairs(tuning)) {
				for (const [gap, loud] of [
					[300, 0.3],
					[500, 0.2],
					[800, 0.2],
				]) {
					const { pluck, run } = await openTuner(tuning)
					run(300)
					pluck(first, sound)
					run(gap)
					pluck(second, { ...sound, amplitude: loud })
					const seen = run(1500).filter((s) => s.after >= RECOGNISED_MS && s.string === second)
					const told = seen.filter((s) => s.hint === 'too-low' || s.hint === 'too-high')
					if (told.length > 0) {
						const worst = Math.max(...told.map((s) => Math.abs(s.cents ?? 0)))
						wrong.push(`${first} > ${second}, ${gap} ms, ${loud}: ${worst.toFixed(1)}`)
					}
				}
			}
			expect(wrong).toEqual([])
		},
		30_000,
	)

	it('G and A of a ukulele: read as soon as the first has faded enough', async () => {
		const { pluck, runUntil, tuner, run } = await openTuner(preset('uke_std'))
		run(300)
		pluck(0, UKULELE)
		run(500)
		pluck(3, UKULELE)
		expect(runUntil(() => tuner.hint.value === 'in-range', 1500)).not.toBeNull()
	})
})

describe('which string it is', () => {
	it('nothing until the first pluck', async () => {
		const { run } = await openTuner(GUITAR)
		const seen = run(1000)
		expect(unique(seen.map((s) => s.string))).toEqual([null])
		expect(unique(seen.map((s) => s.hint))).toEqual([null])
	})

	it('the nearest one: up to half way to its neighbour', async () => {
		const between = async (hz: number) => {
			const { instrument, run, tuner } = await openTuner(GUITAR)
			run(300)
			instrument.pluck(hz)
			run(600)
			return { string: tuner.stringIndex.value, cents: tuner.cents.value }
		}
		expect(await between(95)).toEqual({ string: 0, cents: 246 }) // E2, not A2 at −254
		expect(await between(97)).toEqual({ string: 1, cents: -218 }) // A2, not E2 at +282
	})

	it('two strings with the same note are tuned one after the other', async () => {
		const slack = preset('uke_slack') // G C E G, both G's the same
		const { pluck, runUntil, tuner } = await openTuner(slack)
		for (const [plucked, ticked] of [
			[0, 0],
			[3, 3],
			[1, 1],
			[2, 2],
		]) {
			pluck(plucked, { decay: 0.9 })
			expect(runUntil(() => tuner.tunedStrings.value.has(ticked), 1500)).not.toBeNull()
		}
		expect(tuner.allTuned.value).toBe(true)
	})

	it('a string that rings on does not take over when the plucked one has died', async () => {
		for (const [ringing, short] of [
			[0, 5],
			[1, 2], // a fourth apart: within reach of the reading
			[3, 4],
		]) {
			const { pluck, run } = await openTuner(GUITAR)
			pluck(ringing, { decay: 5, cents: -45 })
			run(1200)
			pluck(short, { decay: 0.3 })
			const seen = run(4000).filter((s) => s.after >= RECOGNISED_MS)
			expect(unique(seen.map((s) => s.string)), `${ringing} under ${short}`).toEqual([short])
			expect(
				seen.map((s) => s.hint),
				`${ringing} under ${short}`,
			).not.toContain('too-low')
		}
	})

	it('a soft pluck under a loud string may go unnoticed; what is shown is then the loud one', async () => {
		for (const [loud, soft] of allPairs(GUITAR)) {
			const { pluck, run } = await openTuner(GUITAR)
			pluck(loud)
			run(1200)
			pluck(soft, { amplitude: 0.03 })
			for (const s of run(700).filter((x) => x.after >= RECOGNISED_MS)) {
				expect([loud, soft], `${loud} > ${soft}`).toContain(s.string)
				expect(s.hint, `${loud} > ${soft}`).not.toBe('too-high')
				expect(s.hint, `${loud} > ${soft}`).not.toBe('too-low')
			}
		}
	}, 30_000)
})

describe('a whole guitar', () => {
	it.each([
		['from the thick string', [0, 1, 2, 3, 4, 5]],
		['from the thin one', [5, 4, 3, 2, 1, 0]],
		['in no order at all', [3, 0, 5, 1, 4, 2]],
	])('%s: one pluck each, all in tune in under 10 seconds', async (_name, order) => {
		const { pluck, run, runUntil, tuner } = await openTuner(GUITAR)
		run(300)
		const started = performance.now()
		for (const index of order) {
			pluck(index)
			expect(
				runUntil(() => tuner.tunedStrings.value.has(index), 2500),
				`string ${index}`,
			).not.toBeNull()
			if (!tuner.allTuned.value) run(400)
		}
		expect(tuner.allTuned.value).toBe(true)
		expect(performance.now() - started).toBeLessThan(10_000)
	})
})

describe('a tuned string plucked again', () => {
	async function tunedThen(cents: number, ms: number) {
		const session = await openTuner(GUITAR)
		session.pluck(1)
		session.run(1600)
		expect(session.tuner.tunedStrings.value.has(1)).toBe(true)
		session.pluck(1, { cents })
		session.run(ms)
		return session.tuner
	}

	it('stays tuned when it still is', async () => {
		const tuner = await tunedThen(1, 2000)
		expect(tuner.tunedStrings.value.has(1)).toBe(true)
		expect(tuner.hint.value).toBe('in-range')
	})

	it('is read again at once, and loses its mark only once it has stayed out of tune', async () => {
		const early = await tunedThen(-20, 800)
		expect(early.hint.value).toBe('too-low')
		expect(early.tunedStrings.value.has(1)).toBe(true)

		const late = await tunedThen(-20, 1800)
		expect(late.tunedStrings.value.has(1)).toBe(false)
	})
})

describe('a locked string', () => {
	it('is read even six semitones off, further than half way to its neighbour', async () => {
		const { pluck, run, tuner } = await openTuner(GUITAR)
		tuner.toggleLock(2)
		expect(tuner.lockedIndex.value).toBe(2)
		expect(tuner.stringIndex.value).toBe(2)
		pluck(2, { cents: -600 })
		run(600)
		expect(tuner.hint.value).toBe('too-low')
		expect(tuner.cents.value).toBe(-600)
	})

	it('stays locked once it is confirmed', async () => {
		const { pluck, run, tuner } = await openTuner(GUITAR)
		tuner.toggleLock(2)
		pluck(2)
		run(1600)
		expect([...tuner.tunedStrings.value]).toEqual([2])
		expect(tuner.lockedIndex.value).toBe(2)
	})

	it('another string plucked shows nothing', async () => {
		const { pluck, run, tuner } = await openTuner(GUITAR)
		tuner.toggleLock(2)
		pluck(5)
		const seen = run(2000)
		expect(unique(seen.map((s) => s.hint))).toEqual([null])
		expect(unique(seen.map((s) => s.string))).toEqual([2])
	})

	it('another string brushed while it rings: at worst no advice, never the wrong one', async () => {
		const { pluck, run, tuner } = await openTuner(GUITAR)
		tuner.toggleLock(2)
		pluck(2, { cents: -20 })
		run(600)
		pluck(5, { amplitude: 0.15 })
		const seen = run(1500)
		expect(unique(seen.map((s) => s.string))).toEqual([2])
		expect(seen.map((s) => s.hint)).not.toContain('too-high')
		expect(seen.map((s) => s.hint)).not.toContain('in-range')
	})

	it('locked while its neighbour still rings: no advice taken from the neighbour', async () => {
		const { pluck, run, tuner } = await openTuner(GUITAR)
		pluck(1)
		run(600)
		tuner.toggleLock(2)
		expect(unique(run(1000).map((s) => s.hint))).toEqual([null])
		pluck(2)
		run(500)
		expect(tuner.hint.value).toBe('in-range')
	})

	it('locked while it rings, taken for its neighbour: read at once, no new pluck needed', async () => {
		const { pluck, run, tuner } = await openTuner(GUITAR)
		pluck(2, { cents: -300 })
		run(600)
		expect(tuner.stringIndex.value).toBe(1)
		tuner.toggleLock(2)
		run(300)
		expect(tuner.hint.value).toBe('too-low')
		expect(tuner.cents.value).toBe(-300)
	})

	it.each(['std6', 'bass_std4', 'uke_std', 'violin_std'])(
		'%s: its harmonic at the 12th fret is read as the string',
		async (id) => {
			for (const index of preset(id).tuning.keys()) {
				const { pluck, run, tuner } = await openTuner(preset(id))
				tuner.toggleLock(index)
				run(300)
				pluck(index, { cents: 1200 - 12, amplitude: 0.15 })
				run(500)
				expect(tuner.hint.value, `string ${index}`).toBe('too-low')
				expect(tuner.cents.value, `string ${index}`).toBeCloseTo(-12, -0.4)
			}
		},
	)

	it('low E locked, D plucked: a note near the octave is still another string', async () => {
		const { pluck, run, tuner } = await openTuner(GUITAR)
		tuner.toggleLock(0)
		pluck(2)
		expect(unique(run(1500).map((s) => s.hint))).toEqual([null])
	})

	it('a tap unlocks it, a tap on another moves the lock', async () => {
		const { tuner } = await openTuner(GUITAR)
		tuner.toggleLock(2)
		tuner.toggleLock(3)
		expect(tuner.lockedIndex.value).toBe(3)
		tuner.toggleLock(3)
		expect(tuner.lockedIndex.value).toBeNull()
	})

	it('changing the tuning unlocks it, and so does stopping', async () => {
		const { active, tuner } = await openTuner(GUITAR)
		tuner.toggleLock(2)
		active.value = preset('dropd')
		await nextTick()
		expect(tuner.lockedIndex.value).toBeNull()
		tuner.toggleLock(2)
		tuner.stop()
		expect(tuner.lockedIndex.value).toBeNull()
	})
})

it('the level follows how loud the sound is, from 0 in a quiet room to 1', async () => {
	const { pluck, run, tuner } = await openTuner(GUITAR, { noise: 0.0005 })
	run(200)
	expect(tuner.level.value).toBeLessThan(0.05)
	pluck(1, { amplitude: 0.05 })
	run(300)
	const soft = tuner.level.value
	pluck(1, { amplitude: 0.5 })
	run(300)
	expect(soft).toBeGreaterThan(0.3)
	expect(tuner.level.value).toBeGreaterThan(soft + 0.2)
	expect(tuner.level.value).toBeLessThanOrEqual(1)
})
