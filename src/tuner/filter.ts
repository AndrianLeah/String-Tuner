/**
 * The low-pass filter in front of every analysis. It runs in our own code, on the raw samples,
 * so each analysis starts from the same sound: a browser filter that moves with the string
 * leaves the buffer half filtered one way and half the other. Pure: no Vue, no Web Audio.
 */

/**
 * Samples to filter before the ones that matter. The filter starts from rest; after these its
 * start is no longer heard, even at the lowest cutoff (lowPassCutoff, 280 Hz).
 */
export const FILTER_WARM_UP = 1500

/**
 * 2nd-order Butterworth low-pass (flat below `cutoffHz`, −3 dB at it, then 12 dB per octave),
 * from rest at `input[from]` to the end. Writes `out[from…]` and nothing before it.
 */
export function lowPass(
	input: Float32Array,
	from: number,
	cutoffHz: number,
	sampleRate: number,
	out: Float32Array,
): void {
	const w = (2 * Math.PI * cutoffHz) / sampleRate
	const alpha = Math.sin(w) / Math.SQRT2
	const cos = Math.cos(w)
	const a0 = 1 + alpha
	const b0 = (1 - cos) / 2 / a0
	const b1 = 2 * b0
	const a1 = (-2 * cos) / a0
	const a2 = (1 - alpha) / a0
	let x1 = 0
	let x2 = 0
	let y1 = 0
	let y2 = 0
	for (let i = from; i < input.length; i++) {
		const x = input[i]
		const y = b0 * (x + x2) + b1 * x1 - a1 * y1 - a2 * y2
		x2 = x1
		x1 = x
		y2 = y1
		y1 = y
		out[i] = y
	}
}
