import { describe, expect, it } from 'vitest'
import { FFT } from './fft'

/** The DFT by its definition, O(N²) */
function naiveDft(re: number[], im: number[], inverse = false) {
	const n = re.length
	const sign = inverse ? 1 : -1
	const outRe: number[] = []
	const outIm: number[] = []
	for (let k = 0; k < n; k++) {
		let sr = 0
		let si = 0
		for (let t = 0; t < n; t++) {
			const a = (sign * 2 * Math.PI * k * t) / n
			sr += re[t] * Math.cos(a) - im[t] * Math.sin(a)
			si += re[t] * Math.sin(a) + im[t] * Math.cos(a)
		}
		outRe.push(sr)
		outIm.push(si)
	}
	return { re: outRe, im: outIm }
}

describe('FFT', () => {
	it('matches the DFT definition, forward and inverse', () => {
		for (const size of [2, 8, 64, 256]) {
			const re = Array.from({ length: size }, (_, i) => Math.sin(i * 1.7) + 0.3 * Math.cos(i * 0.2))
			const im = Array.from({ length: size }, (_, i) => Math.cos(i * 0.9) - 0.5)
			for (const inverse of [false, true]) {
				const expected = naiveDft(re, im, inverse)
				const r = Float64Array.from(re)
				const i = Float64Array.from(im)
				new FFT(size).transform(r, i, inverse)
				for (let k = 0; k < size; k++) {
					expect(r[k]).toBeCloseTo(expected.re[k], 9)
					expect(i[k]).toBeCloseTo(expected.im[k], 9)
				}
			}
		}
	})

	it('round-trips: inverse(forward(x)) / N = x', () => {
		const size = 1024
		const re = Float64Array.from(
			{ length: size },
			(_, i) => Math.sin(i * 0.05) * Math.exp(-i / 500),
		)
		const im = new Float64Array(size)
		const r = re.slice()
		const fft = new FFT(size)
		fft.transform(r, im)
		fft.transform(r, im, true)
		for (let k = 0; k < size; k++) expect(r[k] / size).toBeCloseTo(re[k], 12)
	})

	it('refuses a size that is not a power of 2', () => {
		expect(() => new FFT(48)).toThrow()
		expect(() => new FFT(1)).toThrow()
	})
})
