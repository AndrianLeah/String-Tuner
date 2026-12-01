/** Pure pitch arithmetic used by the tuning engine. No state, no Vue. */

/** Cents from `targetFreq` to `freq` (positive: sharp), not rounded. */
export function centsOff(freq: number, targetFreq: number): number {
	return 1200 * Math.log2(freq / targetFreq)
}

/** The frequency `cents` away from `targetFreq`. */
export function frequencyAt(cents: number, targetFreq: number): number {
	return targetFreq * 2 ** (cents / 1200)
}

/** Median of `arr` (the mean of the two middle values for an even length). */
export function median(arr: readonly number[]): number {
	const s = [...arr].sort((a, b) => a - b)
	const mid = s.length >> 1
	return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}
