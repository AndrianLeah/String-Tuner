/** Chromatic: any note, on the virtual instrument through the whole chain. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CHROMATIC } from '../data/tunings'
import { openTuner } from '../test/session'

const at = (name: string) => CHROMATIC.tuning.findIndex((s) => `${s.note}${s.octave}` === name)
const A2 = at('A2')

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance', 'Date'] })
	vi.spyOn(console, 'log').mockImplementation(() => {})
})
afterEach(() => {
	vi.useRealTimers()
	vi.unstubAllGlobals()
	vi.restoreAllMocks()
})

describe('every note from B0 to E6 is read within half a cent', () => {
	it.each([-31, 18])(
		'%i cents off',
		async (cents) => {
			for (let i = 0; i < CHROMATIC.tuning.length; i++) {
				const { pluck, run, tuner } = await openTuner(CHROMATIC)
				run(300)
				pluck(i, { cents, decay: i < 20 ? 2 : 0.8 })
				run(900)
				const { note, octave } = CHROMATIC.tuning[i]
				expect(tuner.stringIndex.value, `${note}${octave}`).toBe(i)
				const error = Math.abs((tuner.needleCents.value ?? NaN) - cents)
				expect(error, `${note}${octave}`).toBeLessThan(0.5)
			}
		},
		30_000,
	)
})

it('moves to the next note when the pitch glides past half way', async () => {
	const { pluck, run } = await openTuner(CHROMATIC)
	pluck(A2, { centsPerSecond: 40, decay: 4 })
	const seen = run(2400).filter((s) => s.string !== null && s.cents !== null)
	expect([...new Set(seen.map((s) => s.string))]).toEqual([A2, A2 + 1])

	const moved = seen.findIndex((s) => s.string === A2 + 1)
	expect(seen[moved - 1].cents).toBeGreaterThan(50)
	expect(seen[moved - 1].cents).toBeLessThan(62)
	// The needle carries on from the other side, without a gap
	expect(seen[moved].cents).toBeCloseTo((seen[moved - 1].cents as number) - 100, -1)
})

it('holding a note confirms it, and there is never an "all in tune"', async () => {
	const { pluck, run, tuner } = await openTuner(CHROMATIC)
	pluck(A2)
	run(1300)
	expect([...tuner.tunedStrings.value]).toEqual([A2])
	expect(tuner.allTuned.value).toBe(false)
})

it('a new note forgets the confirmed one', async () => {
	const { pluck, run, tuner } = await openTuner(CHROMATIC)
	pluck(A2)
	run(1300)
	pluck(at('B2'))
	run(300)
	expect(tuner.stringIndex.value).toBe(at('B2'))
	expect(tuner.tunedStrings.value.size).toBe(0)
})

it('there is nothing to lock', async () => {
	const { tuner } = await openTuner(CHROMATIC)
	tuner.toggleLock(A2)
	expect(tuner.lockedIndex.value).toBeNull()
})
