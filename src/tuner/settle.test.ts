import { describe, expect, it } from 'vitest'
import { createSettleTracker } from './settle'

/** A tracker fed a pitch that moves `perSecond` cents a second for `ms`, ending at `end` */
function after(ms: number, perSecond: number, end = 0) {
	const tracker = createSettleTracker()
	for (let t = 0; t <= ms; t += 16) tracker.add(end - ((ms - t) / 1000) * perSecond, t)
	return tracker
}

describe('will it end flat?', () => {
	it('a steady pitch in tune will not', () => {
		expect(after(600, 0).fallsOut(0, 3)).toBe(false)
		expect(after(600, 0).fallsOut(-2.9, 3)).toBe(false)
	})

	it('one that falls will, unless it is high enough for where it is heading', () => {
		expect(after(600, -4).fallsOut(0, 3)).toBe(true)
		expect(after(600, -4).fallsOut(4, 3)).toBe(false)
	})

	it('a wider tolerance leaves it more room', () => {
		expect(after(600, -3).fallsOut(0, 3)).toBe(true)
		expect(after(600, -3).fallsOut(0, 5)).toBe(false)
	})

	it('one that rises, as when the string is being tightened, will not', () => {
		expect(after(600, 10).fallsOut(0, 3)).toBe(false)
	})

	it('nothing is said before a quarter of a second of readings', () => {
		expect(after(200, -20).fallsOut(0, 3)).toBe(false)
		expect(after(260, -20).fallsOut(0, 3)).toBe(true)
	})

	it('only the last 400 ms count, and a reset forgets them', () => {
		const tracker = after(600, -20)
		for (let t = 616; t <= 1100; t += 16) tracker.add(0, t)
		expect(tracker.fallsOut(0, 3)).toBe(false)
		const falling = after(600, -20)
		falling.reset()
		expect(falling.fallsOut(0, 3)).toBe(false)
	})
})
