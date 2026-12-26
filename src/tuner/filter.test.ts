import { describe, expect, it } from 'vitest'
import { FILTER_WARM_UP, lowPass } from './filter'

const RATE = 48000
const tone = (hz: number, length = 9600) =>
	Float32Array.from({ length }, (_, i) => Math.sin((2 * Math.PI * hz * i) / RATE))
const rms = (samples: Float32Array) =>
	Math.sqrt(samples.reduce((sum, v) => sum + v * v, 0) / samples.length)

describe('lowPass', () => {
	it.each([
		[100, 0],
		[990, -3],
		[9900, -43],
	])('with its cutoff at 990 Hz, %i Hz comes out at %i dB', (hz, db) => {
		const input = tone(hz)
		const out = new Float32Array(input.length)
		lowPass(input, 0, 990, RATE, out)
		const change = rms(out.subarray(4800)) / rms(input.subarray(4800))
		expect(20 * Math.log10(change)).toBeCloseTo(db, 0)
	})

	it('starts where it is told, and leaves what comes before alone', () => {
		const out = new Float32Array(9600).fill(7)
		lowPass(tone(100), 5000, 990, RATE, out)
		expect(out[4999]).toBe(7)
		expect(out[5000]).not.toBe(7)
	})

	it('after the warm-up, sounds as if it had always been on (the lowest cutoff, 280 Hz)', () => {
		const input = tone(31)
		const always = new Float32Array(input.length)
		lowPass(input, 0, 280, RATE, always)
		const late = new Float32Array(input.length)
		lowPass(input, 5000, 280, RATE, late)
		for (let i = 5000 + FILTER_WARM_UP; i < input.length; i++) {
			expect(Math.abs(late[i] - always[i])).toBeLessThan(1e-5)
		}
	})
})
