import type { Put, Tone } from './scenes'

/** What was asked of every lamp at one moment */
export interface Snapshot {
	readonly light: Float32Array
	readonly tone: Uint8Array
}

/** A lamp reaches 95% of its light in 40 ms and falls under 5% in 160: three time constants */
const RISE_MS = 13
const FALL_MS = 53
/** Nearer than this it is there */
const THERE = 0.004

const TONES = 3

/**
 * A field of small lamps with a little inertia, like real ones. Each frame: `begin`, `put` the
 * picture, then `step`, and `light` is what to draw. No canvas in here.
 */
export class LampField {
	/** The light of each lamp now, three numbers per lamp: ink, off, ok */
	readonly light: Float32Array
	readonly cols: number
	readonly rows: number
	readonly #asked: Float32Array
	readonly #tone: Uint8Array

	constructor(cols: number, rows: number) {
		this.cols = cols
		this.rows = rows
		this.light = new Float32Array(cols * rows * TONES)
		this.#asked = new Float32Array(cols * rows)
		this.#tone = new Uint8Array(cols * rows)
	}

	/** A new picture: every lamp is off until it is put */
	begin(): void {
		this.#asked.fill(0)
	}

	put: Put = (col, row, tone, light) => {
		if (col < 0 || row < 0 || col >= this.cols || row >= this.rows) return
		const i = row * this.cols + col
		if (light <= this.#asked[i]) return
		this.#asked[i] = Math.min(1, light)
		this.#tone[i] = tone
	}

	/** Ask a lamp for exactly this, whatever was put there */
	set(i: number, tone: Tone, light: number): void {
		this.#asked[i] = light
		this.#tone[i] = tone
	}

	/** Let `ms` pass, or no time at all with `still`; false when no lamp was changing */
	step(ms: number, still: boolean): boolean {
		const rise = still ? 1 : 1 - Math.exp(-ms / RISE_MS)
		const fall = still ? 1 : 1 - Math.exp(-ms / FALL_MS)
		let changing = false
		for (let i = 0; i < this.#asked.length; i++) {
			for (let tone = 0; tone < TONES; tone++) {
				const at = i * TONES + tone
				const asked = this.#tone[i] === tone ? this.#asked[i] : 0
				const away = asked - this.light[at]
				if (away > THERE || away < -THERE) {
					this.light[at] = still ? asked : this.light[at] + away * (away > 0 ? rise : fall)
					changing = true
				} else {
					this.light[at] = asked
				}
			}
		}
		return changing
	}

	/** A frozen copy of the picture asked for */
	snapshot(): Snapshot {
		return { light: this.#asked.slice(), tone: this.#tone.slice() }
	}
}
