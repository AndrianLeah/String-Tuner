/**
 * Has the pitch stopped falling? A string plucked hard is stretched, starts sharp and settles
 * lower: read while it passes through the right pitch, it looks in tune and ends flat. Pure: no
 * Vue, no Web Audio.
 */

/**
 * The limits of the rule. They come from synthetic strings (settling.test.ts); recordings of a
 * real guitar are to confirm or correct them.
 */
export const SETTLE = {
	/** The slope is taken over the last readings, this long (ms)… */
	windowMs: 400,
	/** …and is not known before they cover this long, and are this many */
	minMs: 240,
	minReadings: 5,
	/** How far ahead (s) a fall is followed at its present speed */
	horizonS: 1.5,
}

export interface SettleTracker {
	/** A reading, in cents, at `now` (ms) */
	add(cents: number, now: number): void
	/** Will it end below −tolerance if it goes on falling as it does now? */
	fallsOut(needle: number, toleranceCents: number): boolean
	reset(): void
}

export function createSettleTracker(): SettleTracker {
	const readings: { cents: number; at: number }[] = []

	/** Cents a second, by least squares; 0 while there is too little to tell */
	function slope(): number {
		const n = readings.length
		if (n < SETTLE.minReadings || readings[n - 1].at - readings[0].at < SETTLE.minMs) return 0
		let meanAt = 0
		let meanCents = 0
		for (const { at, cents } of readings) {
			meanAt += at / n
			meanCents += cents / n
		}
		let together = 0
		let spread = 0
		for (const { at, cents } of readings) {
			together += (at - meanAt) * (cents - meanCents)
			spread += (at - meanAt) ** 2
		}
		return (together / spread) * 1000
	}

	return {
		add(cents, now) {
			readings.push({ cents, at: now })
			while (now - readings[0].at > SETTLE.windowMs) readings.shift()
		},
		fallsOut(needle, toleranceCents) {
			return needle + Math.min(0, slope()) * SETTLE.horizonS < -toleranceCents
		},
		reset() {
			readings.length = 0
		},
	}
}
