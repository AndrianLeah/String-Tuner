/**
 * An in-place radix-2 complex FFT on Float64Arrays, with its twiddle factors and bit-reversal
 * table computed once per size. Pure: no Vue, no Web Audio.
 */
export class FFT {
	readonly size: number
	private readonly cos: Float64Array
	private readonly sin: Float64Array
	private readonly reversed: Uint32Array

	constructor(size: number) {
		if (size < 2 || (size & (size - 1)) !== 0) {
			throw new Error(`FFT size must be a power of 2, got ${size}`)
		}
		this.size = size
		const half = size >> 1
		this.cos = new Float64Array(half)
		this.sin = new Float64Array(half)
		for (let i = 0; i < half; i++) {
			this.cos[i] = Math.cos((2 * Math.PI * i) / size)
			this.sin[i] = Math.sin((2 * Math.PI * i) / size)
		}
		const bits = Math.log2(size)
		this.reversed = new Uint32Array(size)
		for (let i = 0; i < size; i++) {
			let r = 0
			for (let b = 0; b < bits; b++) r = (r << 1) | ((i >>> b) & 1)
			this.reversed[i] = r
		}
	}

	/**
	 * Transform `re` + i·`im` in place: X[k] = Σ x[n]·e^(−2πikn/N), or with `inverse` the
	 * conjugate transform, unscaled (divide by `size` to invert).
	 */
	transform(re: Float64Array, im: Float64Array, inverse = false) {
		const n = this.size
		const reversed = this.reversed
		for (let i = 0; i < n; i++) {
			const j = reversed[i]
			if (j > i) {
				const tr = re[i]
				re[i] = re[j]
				re[j] = tr
				const ti = im[i]
				im[i] = im[j]
				im[j] = ti
			}
		}
		const sign = inverse ? 1 : -1
		for (let len = 2; len <= n; len <<= 1) {
			const half = len >> 1
			const step = n / len
			for (let start = 0; start < n; start += len) {
				for (let k = 0; k < half; k++) {
					const wr = this.cos[k * step]
					const wi = sign * this.sin[k * step]
					const a = start + k
					const b = a + half
					const tr = re[b] * wr - im[b] * wi
					const ti = re[b] * wi + im[b] * wr
					re[b] = re[a] - tr
					im[b] = im[a] - ti
					re[a] += tr
					im[a] += ti
				}
			}
		}
	}
}
