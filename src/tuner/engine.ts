/**
 * The tuning engine — a sequential string tuner, with no Vue and no audio APIs.
 *
 * Flow:
 *  1. Start on string 0. Stay on it until it is confirmed in tune.
 *  2. Once in tune, move on to the next string not yet tuned.
 *  3. The user can pick any string to jump to it (a tuned one is checked again).
 *  4. When every string is confirmed, report it (onAllTuned).
 *
 * It is fed one AudioFrame per tick (~60 fps) with the time of the tick: the pitch the detector
 * found (src/tuner/detector.ts) and how clear it was. Each frame becomes a reading, in cents
 * from the string being tuned, or nothing:
 *  - Clarity: cfg.clarityThreshold to start a reading, cfg.sustainClarity to carry one on
 *    through the quieter tail of the note. Another string ringing as loud lowers the clarity of
 *    the whole sound without spoiling the narrow-band measurement: a less clear frame still
 *    counts when its fundamental and 2nd harmonic give the same pitch.
 *  - Range: up to a fifth either way reads as this string, so a string far off still gets its
 *    "tune up / tune down". A pitch an octave up (±300¢) is its 2nd harmonic, read as the
 *    string. Anything else is another note, and is ignored.
 *  - Other strings: a pitch far from this string but on one already tuned is that string still
 *    ringing, and is ignored. So is a pitch with almost nothing at its fundamental and octave:
 *    strings ringing together whose sum repeats at this string's period (B3 and E4 make an E2).
 * Readings pass a 5-reading median (one wrong frame never shows) and a smoother that follows a
 * peg being turned at once and holds the needle steady otherwise, trusting readings more the
 * better their harmonics agree (noise pulls each its own way). The string is in tune within
 * ±ACCEPT_CENTS (and stays so until it drifts past ±RELEASE_CENTS, so the colour does not
 * flicker at the edge), and is confirmed after cfg.stableMs in tune. The values the UI shows are
 * kept in `display`, written at most every DISPLAY_INTERVAL_MS (~30 fps).
 */
import type { AudioFrame } from '../composables/useAudioCapture'
import type { TuningPreset } from '../data/tunings'
import { READ_RANGE_CENTS } from './detector'
import { instrumentConfig, type InstrumentConfig } from './instruments'
import { centsOff, frequencyAt, median } from './pitch'
import type { SessionLog } from './sessionLog'

/**
 * In tune: within ±3 cents (it was ±8, wide enough for two strings to beat audibly against each
 * other). The reading itself is good to a fraction of a cent: this is the player's tolerance,
 * not the tuner's error.
 */
export const ACCEPT_CENTS = 3
/** Once in tune, the reading may drift this far before it counts as off again */
const RELEASE_CENTS = 4
/** A pitch this close to an octave above the string is its 2nd harmonic */
const OCTAVE_FOLD_CENTS = 300
/** Readings within this of the string are always its own, whatever else rings */
const NEAR_TARGET_CENTS = 100
/** A pitch this close to a tuned string (or its octave) is that string still ringing */
const RINGING_MATCH_CENTS = 40
/**
 * Least share of the sound's energy at the pitch and its octave for it to be a string of its
 * own. A string through a phone microphone that barely hears it has 15% or more there; a
 * phantom pitch made up by other strings, next to nothing.
 */
const MIN_FUNDAMENTAL_SHARE = 0.05
/**
 * A frame below the clarity gate still counts when its fundamental and 2nd harmonic agree
 * within this (cents): the sound is a blend, the narrow-band measurement is not
 */
const CONSISTENT_SPREAD_CENTS = 1
/** …but not below this clarity: the string must still be a good part of what is heard */
const BLEND_MIN_CLARITY = 0.55
/** Harmonics this far apart (cents) halve the trust in a reading */
const HALF_TRUST_SPREAD_CENTS = 2
/** Readings in the median filter (~80 ms) */
const MEDIAN_SIZE = 5
/**
 * Readings a note needs before it can count as in tune: its very first one, taken while the
 * attack still fills the window, can be a couple of cents off
 */
const MIN_READINGS_IN_TUNE = 3
/** Needle smoothing time constants (ms) for a steady note, and for a note on the move */
const SMOOTH_STEADY_MS = 60
const SMOOTH_MOVING_MS = 25
/** A median this far (cents) from the needle means the note is moving */
const MOVING_CENTS = 3
/** Readings closer together than this (ms) belong to one note: the sustain gate applies */
const TRACKING_GAP_MS = 150
/** How long (ms) the last reading stays on screen after the sound becomes unclear or stops */
const SIGNAL_HOLD_MS = 500
/** How long (ms) the string may stay off before the stability ring empties */
const STABILITY_RESET_MS = 150
/** Minimum ms between writes of the display values (~30fps) */
const DISPLAY_INTERVAL_MS = 33
/** Longest tick (ms) counted towards the stability time: longer gaps are a stalled page */
const MAX_TICK_MS = 100
/** Logging interval (ms) — throttles log lines to ~2/s */
const LOG_INTERVAL_MS = 500

export type TunerHint = 'too-high' | 'too-low' | 'in-range' | null

/** What the UI shows */
export interface TunerDisplay {
	/** The string's frequency as heard, Hz, one decimal */
	frequency: number | null
	/** Cents from the string, rounded */
	cents: number | null
	hint: TunerHint
	/** 0–1: progress toward confirming current string as in tune */
	stabilityProgress: number
	/** Float cents for needle — holds last position on signal loss */
	needleCents: number | null
	/** Clarity (0–1) of the last reading — drives needle opacity in the UI */
	signalClarity: number
}

/** Ticks by outcome, for the session report */
export interface TickCounters {
	total: number
	/** Frames read as this string */
	hasSignal: number
	/** …of which an octave up, folded down */
	octaveFolded: number
	/** No pitch at all (silence, noise, a note just starting) */
	silence: number
	/** A pitch, too unclear to trust */
	unclear: number
	/** Another note, beyond a fifth from the string */
	offRange: number
	/** A tuned string still ringing */
	ringing: number
	/** A period with nothing at its fundamental: other strings ringing together */
	phantom: number
}

export interface TunerEngine {
	readonly display: Readonly<TunerDisplay>
	/** 0-based index into the tuning — the string currently being tuned */
	readonly lockedStringIndex: number
	/** Frequency (Hz) of the string currently being tuned */
	readonly targetFrequency: number
	/** Indices of strings confirmed tuned (a new Set on every change) */
	readonly tunedStrings: ReadonlySet<number>
	readonly allTuned: boolean
	readonly config: InstrumentConfig
	readonly counters: Readonly<TickCounters>
	/** Analyse one frame heard at `now` (ms, performance.now()) */
	process(frame: AudioFrame, now: number): void
	/** Jump to a string; if it was confirmed, un-mark it so it gets checked again */
	selectString(index: number): void
	/** Use another tuning, with its instrument's settings, from its first string */
	setTuning(tuning: TuningPreset): void
	/** Back to the first string, nothing tuned */
	reset(): void
	resetCounters(): void
}

export function createTunerEngine(
	initialTuning: TuningPreset,
	{ log, onAllTuned }: { log: SessionLog; onAllTuned: () => void },
): TunerEngine {
	let tuning = initialTuning
	let cfg = instrumentConfig(tuning.category)

	const display: TunerDisplay = {
		frequency: null,
		cents: null,
		hint: null,
		stabilityProgress: 0,
		needleCents: null,
		signalClarity: 0,
	}
	let lockedStringIndex = 0
	let tunedStrings = new Set<number>()
	let allTuned = false
	const counters: TickCounters = {
		total: 0,
		hasSignal: 0,
		octaveFolded: 0,
		silence: 0,
		unclear: 0,
		offRange: 0,
		ringing: 0,
		phantom: 0,
	}

	// --- Per-string state ---
	/** The last readings, in cents, for the median */
	let recent: number[] = []
	/** The needle, in cents; null until the first reading of a note */
	let smoothed: number | null = null
	let inTune = false
	/** Time (ms) in tune so far; the string is confirmed at cfg.stableMs */
	let inTuneMs = 0
	/** Since when the reading has been off, while it is */
	let offSince: number | null = null
	let lastReadingTime: number | null = null
	// --- Timing ---
	let lastTick: number | null = null
	let lastDisplayTime = -Infinity
	let lastLogTime = -Infinity

	function target(): number {
		return tuning.tuning[lockedStringIndex].frequency
	}

	function resetStringProgress() {
		recent = []
		smoothed = null
		inTune = false
		inTuneMs = 0
		offSince = null
		lastReadingTime = null
		lastDisplayTime = -Infinity
		display.frequency = null
		display.cents = null
		display.hint = null
		display.stabilityProgress = 0
		display.needleCents = null
		display.signalClarity = 0
	}

	function reset() {
		lockedStringIndex = 0
		tunedStrings = new Set()
		allTuned = false
		resetStringProgress()
	}

	function advanceToNextUntuned(fromIndex: number) {
		const count = tuning.tuning.length
		for (let offset = 1; offset <= count; offset++) {
			const next = (fromIndex + offset) % count
			if (!tunedStrings.has(next)) {
				lockedStringIndex = next
				resetStringProgress()
				return
			}
		}
		// Every string is in tune: the display keeps the last reading, full ring and all
		allTuned = true
		onAllTuned()
	}

	function selectString(index: number) {
		if (tunedStrings.has(index)) {
			const next = new Set(tunedStrings)
			next.delete(index)
			tunedStrings = next
		}
		allTuned = false
		lockedStringIndex = index
		resetStringProgress()
	}

	/** Is `pitch` (far from the string being tuned) a tuned string, or its octave, ringing on? */
	function isTunedStringRinging(pitch: number): boolean {
		for (const index of tunedStrings) {
			if (index === lockedStringIndex) continue
			const f = tuning.tuning[index].frequency
			if (
				Math.abs(centsOff(pitch, f)) <= RINGING_MATCH_CENTS ||
				Math.abs(centsOff(pitch, 2 * f)) <= RINGING_MATCH_CENTS
			) {
				return true
			}
		}
		return false
	}

	/** The frame as cents from the string being tuned, or null when it is not this string */
	function read(
		{ pitch, clarity, fundamentalShare, harmonicSpread }: AudioFrame,
		now: number,
	): number | null {
		if (!(pitch > 0)) {
			counters.silence++
			return null
		}
		const tracking = lastReadingTime !== null && now - lastReadingTime <= TRACKING_GAP_MS
		const clear = clarity >= (tracking ? cfg.sustainClarity : cfg.clarityThreshold)
		const consistentBlend =
			clarity >= BLEND_MIN_CLARITY && harmonicSpread <= CONSISTENT_SPREAD_CENTS
		if (!clear && !consistentBlend) {
			counters.unclear++
			return null
		}
		let cents = centsOff(pitch, target())
		if (Math.abs(cents) > READ_RANGE_CENTS) {
			if (Math.abs(cents - 1200) > OCTAVE_FOLD_CENTS) {
				counters.offRange++
				return null
			}
			cents -= 1200
			counters.octaveFolded++
		}
		if (Math.abs(cents) > NEAR_TARGET_CENTS && isTunedStringRinging(pitch)) {
			counters.ringing++
			return null
		}
		if (fundamentalShare < MIN_FUNDAMENTAL_SHARE) {
			counters.phantom++
			return null
		}
		return cents
	}

	/**
	 * 0.1–1: how far to trust a reading. Mostly how well its fundamental and 2nd harmonic agree
	 * (noise in the bands pulls them apart, other strings do not), a little its clarity.
	 */
	function trustIn({ clarity, harmonicSpread }: AudioFrame): number {
		const agreement = 1 / (1 + (harmonicSpread / HALF_TRUST_SPREAD_CENTS) ** 2)
		const clearness = Math.min(1, Math.max(0, (clarity - 0.5) / 0.45))
		return Math.max(0.1, agreement * (0.5 + 0.5 * clearness))
	}

	function takeReading(cents: number, trust: number, now: number, tickMs: number) {
		counters.hasSignal++
		// A note after a silence starts afresh; within one note, time runs from reading to reading
		let dt = tickMs
		if (lastReadingTime === null || now - lastReadingTime > SIGNAL_HOLD_MS) {
			recent = []
			smoothed = null
		} else if (now - lastReadingTime <= TRACKING_GAP_MS) {
			dt = Math.min(MAX_TICK_MS, now - lastReadingTime)
		}
		lastReadingTime = now

		recent.push(cents)
		if (recent.length > MEDIAN_SIZE) recent.shift()
		const filtered = median(recent)
		if (smoothed === null) {
			smoothed = filtered
		} else {
			const diff = filtered - smoothed
			const timeConstant =
				(Math.abs(diff) > MOVING_CENTS ? SMOOTH_MOVING_MS : SMOOTH_STEADY_MS) / trust
			smoothed += diff * (1 - Math.exp(-dt / timeConstant))
		}

		const off = Math.abs(smoothed)
		inTune = recent.length >= MIN_READINGS_IN_TUNE && off <= (inTune ? RELEASE_CENTS : ACCEPT_CENTS)
		if (inTune) {
			offSince = null
			inTuneMs += dt
		} else {
			if (offSince === null) offSince = now
			if (now - offSince >= STABILITY_RESET_MS) inTuneMs = 0
		}
	}

	function showReading(clarity: number, now: number) {
		if (smoothed === null) return
		lastDisplayTime = now
		display.frequency = Math.round(frequencyAt(smoothed, target()) * 10) / 10
		display.cents = Math.round(smoothed) || 0
		display.needleCents = smoothed
		display.hint = inTune ? 'in-range' : smoothed > 0 ? 'too-high' : 'too-low'
		display.stabilityProgress = Math.min(1, inTuneMs / cfg.stableMs)
		display.signalClarity = clarity
	}

	/** No reading this tick: hold the last one for a while, then blank it (the needle stays) */
	function noReading(now: number, isDisplayFrame: boolean) {
		if (lastReadingTime !== null && now - lastReadingTime < SIGNAL_HOLD_MS) return
		lastReadingTime = null
		recent = []
		smoothed = null
		inTune = false
		inTuneMs = 0
		offSince = null
		if (isDisplayFrame) {
			lastDisplayTime = now
			display.frequency = null
			display.cents = null
			display.hint = null
			display.stabilityProgress = 0
			display.signalClarity = 0
		}
	}

	function confirmString() {
		const index = lockedStringIndex
		log.add(
			`STRING_CONFIRMED str=${index} at ${(smoothed ?? 0).toFixed(2)}¢ after ${inTuneMs.toFixed(0)}ms in tune`,
		)
		tunedStrings = new Set(tunedStrings).add(index)
		advanceToNextUntuned(index)
	}

	function process(frame: AudioFrame, now: number) {
		if (allTuned) return
		const tickMs = lastTick === null ? 0 : Math.min(MAX_TICK_MS, Math.max(0, now - lastTick))
		lastTick = now
		counters.total++
		const isDisplayFrame = now - lastDisplayTime >= DISPLAY_INTERVAL_MS

		const cents = read(frame, now)
		if (cents === null) noReading(now, isDisplayFrame)
		else {
			takeReading(cents, trustIn(frame), now, tickMs)
			if (isDisplayFrame || (inTune && inTuneMs >= cfg.stableMs)) showReading(frame.clarity, now)
		}

		if (now - lastLogTime >= LOG_INTERVAL_MS) {
			lastLogTime = now
			const s = tuning.tuning[lockedStringIndex]
			log.add(
				`t=${(now / 1000).toFixed(2)}s str=${s.note}${s.octave}(${s.frequency.toFixed(1)}Hz)` +
					` pitch=${frame.pitch.toFixed(2)}Hz clarity=${frame.clarity.toFixed(3)}` +
					` share=${frame.fundamentalShare.toFixed(2)} spread=${frame.harmonicSpread.toFixed(1)}¢ rms=${frame.rms.toFixed(4)}` +
					` reading=${cents === null ? '-' : `${cents.toFixed(1)}¢`}` +
					` needle=${smoothed === null ? '-' : `${smoothed.toFixed(2)}¢`}` +
					` inTune=${inTune} progress=${(inTuneMs / cfg.stableMs).toFixed(2)}`,
			)
		}

		if (inTune && inTuneMs >= cfg.stableMs) confirmString()
	}

	return {
		display,
		get lockedStringIndex() {
			return lockedStringIndex
		},
		get targetFrequency() {
			return target()
		},
		get tunedStrings() {
			return tunedStrings
		},
		get allTuned() {
			return allTuned
		},
		get config() {
			return cfg
		},
		counters,
		process,
		selectString,
		setTuning(next) {
			tuning = next
			cfg = instrumentConfig(next.category)
			reset()
		},
		reset,
		resetCounters() {
			for (const key of Object.keys(counters) as (keyof TickCounters)[]) counters[key] = 0
		},
	}
}
