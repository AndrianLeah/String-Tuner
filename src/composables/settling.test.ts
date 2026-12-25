/**
 * A plucked string starts sharp and falls: it is in tune only once it has stopped where it
 * should be. On the virtual instrument, through the whole chain.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PRESET_TUNINGS, type TuningPreset } from '../data/tunings'
import { openTuner } from '../test/session'
import type { InstrumentOptions } from '../test/virtualInstrument'

const GUITAR = PRESET_TUNINGS.find((t) => t.id === 'std6') as TuningPreset
const STRINGS = [
	['E2', 0],
	['G3', 3],
] as const

/** Pluck string `index` so that it settles `ends` cents off, from `sharp` cents above that */
async function settle(
	index: number,
	ends: number,
	sharp: number,
	seconds: number,
	room: InstrumentOptions = {},
) {
	const session = await openTuner(GUITAR, room)
	session.run(300)
	session.pluck(index, { cents: ends, ...(sharp && { glide: { cents: sharp, seconds } }) })
	return session
}
const confirmed = ({ tuner, runUntil }: Awaited<ReturnType<typeof settle>>, ms: number) =>
	runUntil(() => tuner.tunedStrings.value.size > 0, ms)

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance', 'Date'] })
	vi.spyOn(console, 'log').mockImplementation(() => {})
})
afterEach(() => {
	vi.useRealTimers()
	vi.unstubAllGlobals()
	vi.restoreAllMocks()
})

describe.each(STRINGS)('%s', (_name, index) => {
	it.each([
		[-5, 10, 0.5],
		[-5, 10, 1],
		[-5, 15, 1.5],
		[-8, 15, 1],
		[-8, 20, 1.5],
	])('ends %i cents off, from %i sharp over %f s: never confirmed', async (ends, sharp, s) => {
		expect(confirmed(await settle(index, ends, sharp, s), 4500)).toBeNull()
	})

	it.each([
		[0, 5, 0.5],
		[0, 10, 0.5],
		[0, 20, 0.5],
		[0, 10, 1],
		[2, 10, 0.5],
		[-2, 10, 0.5],
	])('ends %i cents off, from %i sharp over %f s: confirmed in 3 s', async (ends, sharp, s) => {
		expect(confirmed(await settle(index, ends, sharp, s), 3000)).not.toBeNull()
	})

	it('steady and in tune: confirmed as fast as ever', async () => {
		expect(confirmed(await settle(index, 0, 0, 0), 1300)).not.toBeNull()
	})

	it('steady in a noisy room: hardly any later', async () => {
		expect(confirmed(await settle(index, 0, 0, 0, { noise: 0.03 }), 1600)).not.toBeNull()
	})

	it('while it falls, the ring does not fill', async () => {
		const { run } = await settle(index, 0, 10, 0.5)
		// 10 cents over 0.5 s fall at 4 cents a second or faster for the first 0.8 s
		for (const s of run(800)) expect(s.progress).toBeLessThan(0.2)
	})
})
