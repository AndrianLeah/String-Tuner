/**
 * Is there still a sound to listen to? A phone call, another app or a locked screen can stop the
 * microphone or the sound's own clock without a word: the samples are then zeros, or the last
 * ones over and over, and a string could be confirmed from them. Pure: no Web Audio.
 */

export interface SoundState {
	/** The sound's own clock (AudioContext.currentTime), in seconds */
	clock: number
	/** The microphone is there but gives nothing for now, as during a call */
	muted: boolean
	/** The newest samples as they come from the microphone */
	samples: Float32Array
}

/** ok · frozen: do not read, it may come back · lost: gone for good · silent: only zeros */
export type SoundHealth = 'ok' | 'frozen' | 'lost' | 'silent'

/** The clock goes in steps, up to this long (ms) on slow devices; longer, and it has stopped */
const CLOCK_STEP_MS = 250
/** Without a clock or a microphone for this long (ms) it is not coming back by itself */
const LOST_MS = 2000
/**
 * Zeros for this long (ms): a real microphone is never this quiet. Not sooner, because some
 * devices cut a quiet room to zeros until there is something to hear.
 */
const SILENT_MS = 8000
/** Between two looks further apart than this (ms) the page was asleep, and so were we */
const ASLEEP_MS = 500
/** Newest samples looked at for a sign of life */
const SAMPLES = 2048

export function createSoundWatch() {
	let lastLook: number | null = null
	let lastClock = -1
	/** When (ms) the clock last moved, the microphone was last on, and a sample was not zero */
	let moved = 0
	let open = 0
	let heard = 0

	return function look({ clock, muted, samples }: SoundState, now: number): SoundHealth {
		if (lastLook === null || now - lastLook > ASLEEP_MS) moved = open = heard = now
		lastLook = now
		if (clock !== lastClock) moved = now
		lastClock = clock
		if (!muted) open = now
		if (samples.subarray(-SAMPLES).some((sample) => sample !== 0)) heard = now

		if (now - moved > LOST_MS || now - open > LOST_MS) return 'lost'
		if (now - heard > SILENT_MS) return 'silent'
		return muted || now - moved > CLOCK_STEP_MS ? 'frozen' : 'ok'
	}
}
