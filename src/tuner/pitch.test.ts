import { describe, expect, it } from 'vitest'
import { centsOff, frequencyAt, median } from './pitch'

const E2 = 82.4069

describe('centsOff', () => {
	it('is 0 for the same frequency, ±1200 for an octave, ±100 for a semitone', () => {
		expect(centsOff(E2, E2)).toBe(0)
		expect(centsOff(E2 * 2, E2)).toBeCloseTo(1200, 9)
		expect(centsOff(E2 / 2, E2)).toBeCloseTo(-1200, 9)
		expect(centsOff(E2 * 2 ** (1 / 12), E2)).toBeCloseTo(100, 9)
	})

	it('keeps fractions of a cent', () => {
		expect(centsOff(E2 * 2 ** (0.25 / 1200), E2)).toBeCloseTo(0.25, 9)
		expect(centsOff(E2 * 2 ** (-7.6 / 1200), E2)).toBeCloseTo(-7.6, 9)
	})
})

describe('frequencyAt', () => {
	it('is the inverse of centsOff', () => {
		for (const cents of [-700, -12.5, 0, 3, 1200]) {
			expect(centsOff(frequencyAt(cents, E2), E2)).toBeCloseTo(cents, 9)
		}
	})
})

describe('median', () => {
	it('is the middle value, the mean of the two middle ones for an even count', () => {
		expect(median([3, 1, 2])).toBe(2)
		expect(median([4, 1, 3, 2])).toBe(2.5)
	})

	it('ignores a single octave-error spike', () => {
		expect(median([82, 82.4, 164.8, 82.3, 82.5])).toBe(82.4)
	})

	it('does not reorder its input', () => {
		const input = [3, 1, 2]
		median(input)
		expect(input).toEqual([3, 1, 2])
	})
})
