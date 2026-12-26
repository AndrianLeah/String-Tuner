/**
 * The tuning engine: which string is being tuned, how far off it is, and when it is in tune.
 * No Vue and no audio APIs.
 *
 * Flow:
 *  1. A note starts (`onset`, from src/tuner/pluck.ts): the string nearest to it is the one being
 *     read, until another note starts. Of two strings with the same note, the one still to tune.
 *  2. A string locked by the user is the only one read, whatever else is plucked.
 *  3. Once in tune long enough, the string is confirmed. It is still the one being read: plucked
 *     again, it keeps its mark unless it stays out of tune as long.
 *  4. When every string is confirmed, report it (onAllTuned).
 * In the chromatic tuning the strings are all the semitones: nothing is locked, a confirmed note
 * is forgotten at the next one, and a pitch that glides past half way is read as its neighbour.
 *
 * It is fed one AudioFrame per tick (~60 fps) with the time of the tick: the pitch the detector
 * found (src/tuner/detector.ts) and how clear it was. Each frame becomes a reading, in cents
 * from the string being read, or nothing:
 *  - Clarity: cfg.clarityThreshold to start a reading, cfg.sustainClarity to carry one on
 *    through the quieter tail of the note. Another string ringing as loud lowers the clarity of
 *    the whole sound without spoiling the narrow-band measurement: a less clear frame still
 *    counts when its fundamental and 2nd harmonic give the same pitch.
 *  - Range: up to a fifth either way reads as this string, so a string far off still gets its
 *    "tune up / tune down". A pitch an octave up (±300¢) is its 2nd harmonic, read as the
 *    string. Anything else is another note, and is ignored.
 *  - Close neighbours: two strings a tone apart ringing together pull each other's pitch by up to
 *    half a semitone, and each harmonic by its own amount. For a while after one of them, a
 *    reading counts only when its harmonics agree.
 *  - Other strings: a pitch moves as fast as a peg turns. One that jumps with no new note is
 *    another string, heard once this one has died away, and is ignored. So is a pitch with
 *    almost nothing at its fundamental and octave: strings ringing together whose sum repeats
 *    at this string's period (B3 and E4 make an E2).
 * Readings pass a 5-reading median (one wrong frame never shows) and a smoother that follows a
 * peg being turned at once and holds the needle steady otherwise, trusting readings more the
 * better their harmonics agree (noise pulls each its own way). The string is in tune within the
 * tolerance (±ACCEPT_CENTS unless changed; it stays so until it drifts one cent past it, so the
 * colour does not flicker at the edge), and is confirmed after cfg.stableMs in tune. While its
 * pitch is falling out of the tolerance (src/tuner/settle.ts) that time runs backwards. The values the UI shows are
 * kept in `display`, written at most every DISPLAY_INTERVAL_MS (~30 fps).
 */
import type { AudioFrame } from '../composables/useAudioCapture'
import type { TuningPreset } from '../data/tunings'
import { READ_RANGE_CENTS } from './detector'
import { instrumentConfig, type InstrumentConfig } from './instruments'
import { centsOff, frequencyAt, median } from './pitch'
import type { PitchRange } from './pluck'
import type { SessionLog } from './sessionLog'
import { createSettleTracker } from './settle'

/**
 * In tune: within ±3 cents (it was ±8, wide enough for two strings to beat audibly against each
 * other). The reading itself is good to a fraction of a cent: this is the player's tolerance,
 * not the tuner's error.
 */
export const ACCEPT_CENTS = 3
/** Once in tune, the reading may drift this much further before it counts as off again */
const RELEASE_EXTRA_CENTS = 1
/** A pitch this close to an octave above the string is its 2nd harmonic */
const OCTAVE_FOLD_CENTS = 300
/** How far (cents) beyond the lowest and the highest string a note still belongs to them */
const BEYOND_STRINGS_CENTS = 500
/** …and beyond the lowest and the highest note of the chromatic tuning */
const BEYOND_NOTES_CENTS = 60
/** Chromatic: this far off (cents) for this many readings, the pitch is the next note's */
const NEXT_NOTE_CENTS = 55
const NEXT_NOTE_READINGS = 3
/** Between two strings this much further apart (cents) or less, the one still to tune wins */
const SAME_NOTE_CENTS = 1
/** From one reading to the next, a string moves less than this (cents): a jump is another one */
const MAX_JUMP_CENTS = 150
/**
 * A string locked while others ring has not been plucked yet. Readings within this of it are its
 * own; further off, a pitch this close to another string (or its octave) is that one ringing
 */
const NEAR_TARGET_CENTS = 100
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
/**
 * A note this close (cents) to the one being read, and struck less than this long (ms) ago, may
 * still be in the measurement: its band reaches that far. Nearer, it is the same string.
 */
const NEIGHBOUR_CENTS = { from: 50, to: 300 }
const NEIGHBOUR_RINGS_MS = 5000
/** With such a neighbour, the harmonics must agree within this (cents) for a reading to count */
const NEIGHBOUR_SPREAD_CENTS = 3
/**
 * A note belongs to the octave of the locked string, as its harmonic at the 12th fret does, when
 * it is nearer to that octave than to any other string by at least this (cents)
 */
const OCTAVE_MARGIN_CENTS = 50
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
	/** A pitch pulled off by a string a tone away */
	pulled: number
	/** Another note, beyond a fifth from the string */
	offRange: number
	/** Another string still ringing */
	ringing: number
	/** A period with nothing at its fundamental: other strings ringing together */
	phantom: number
}

export interface TunerEngine {
	readonly display: Readonly<TunerDisplay>
	/** 0-based index into the tuning: the string being read; null until the first pluck */
	readonly stringIndex: number | null
	/** The string the user locked, if any: it is then the one being read */
	readonly lockedIndex: number | null
	/** Frequency (Hz) of the string being read; of the first string until there is one */
	readonly targetFrequency: number
	/** Where to listen for new notes */
	readonly range: PitchRange
	/** Indices of strings confirmed tuned (a new Set on every change) */
	readonly tunedStrings: ReadonlySet<number>
	readonly allTuned: boolean
	readonly config: InstrumentConfig
	readonly counters: Readonly<TickCounters>
	/** Analyse one frame heard at `now` (ms, performance.now()) */
	process(frame: AudioFrame, now: number): void
	/** Read only this string; the one already locked: read any string again */
	toggleLock(index: number): void
	/** Use another tuning, with its instrument's settings, from the start */
	setTuning(tuning: TuningPreset): void
	/** In tune within this many cents either way */
	setTolerance(cents: number): void
	/** Back to the start: no string yet, nothing locked, nothing tuned */
	reset(): void
	resetCounters(): void
}

/** From well below the lowest string to well above the highest */
function rangeOf(tuning: TuningPreset): PitchRange {
	const strings = tuning.tuning.map((s) => s.frequency)
	const beyond = tuning.chromatic ? BEYOND_NOTES_CENTS : BEYOND_STRINGS_CENTS
	return {
		lowHz: frequencyAt(-beyond, Math.min(...strings)),
		highHz: frequencyAt(beyond, Math.max(...strings)),
	}
}

export function createTunerEngine(
	initialTuning: TuningPreset,
	{ log, onAllTuned }: { log: SessionLog; onAllTuned: () => void },
): TunerEngine {
	let tuning = initialTuning
	let cfg = instrumentConfig(tuning.category)
	let range = rangeOf(tuning)
	let tolerance = ACCEPT_CENTS
	const settling = createSettleTracker()
	/** Chromatic: readings in a row that are nearer to the next note */
	let nextNoteReadings = 0

	const display: TunerDisplay = {
		frequency: null,
		cents: null,
		hint: null,
		stabilityProgress: 0,
		needleCents: null,
		signalClarity: 0,
	}
	let stringIndex: number | null = null
	let lockedIndex: number | null = null
	let tunedStrings = new Set<number>()
	let allTuned = false
	const counters: TickCounters = {
		total: 0,
		hasSignal: 0,
		octaveFolded: 0,
		silence: 0,
		unclear: 0,
		pulled: 0,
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
	/**
	 * Where the string was last heard, in cents: at first where its note started. Null for a
	 * string locked and not plucked since; Infinity while the note heard is another string's.
	 */
	let heardAt: number | null = null
	/** The notes struck lately: their pitch (Hz) and when (ms) */
	let struck: { pitch: number; at: number }[] = []
	// --- Timing ---
	let lastTick: number | null = null
	let lastDisplayTime = -Infinity
	let lastLogTime = -Infinity

	function target(): number {
		return tuning.tuning[stringIndex ?? 0].frequency
	}

	/** Start the reading over; what is on the screen stays until the next one */
	function startReading() {
		recent = []
		smoothed = null
		inTune = false
		inTuneMs = 0
		offSince = null
		settling.reset()
		nextNoteReadings = 0
	}

	/** Read string `index` from here on, with nothing on the screen yet */
	function readString(index: number | null) {
		if (tuning.chromatic && index !== stringIndex) tunedStrings = new Set()
		stringIndex = index
		startReading()
		lastReadingTime = null
		heardAt = null
		lastDisplayTime = -Infinity
		display.frequency = null
		display.cents = null
		display.hint = null
		display.stabilityProgress = 0
		display.needleCents = null
		display.signalClarity = 0
	}

	function reset() {
		lockedIndex = null
		tunedStrings = new Set()
		allTuned = false
		struck = []
		readString(null)
	}

	function toggleLock(index: number) {
		if (tuning.chromatic) return
		allTuned = false
		if (lockedIndex === index) {
			lockedIndex = null
			return
		}
		lockedIndex = index
		if (stringIndex !== index) readString(index)
	}

	/** The string a note at `pitch` belongs to */
	function nearestString(pitch: number): number {
		let nearest = 0
		let least = Infinity
		tuning.tuning.forEach((string, index) => {
			const distance =
				Math.abs(centsOff(pitch, string.frequency)) +
				(tunedStrings.has(index) ? SAME_NOTE_CENTS : 0)
			if (distance < least) {
				least = distance
				nearest = index
			}
		})
		return nearest
	}

	/** Cents from the locked string, an octave up included; null for a note of another string */
	function centsFromLocked(pitch: number): number | null {
		const cents = centsOff(pitch, target())
		if (Math.abs(cents) <= READ_RANGE_CENTS) return cents
		const fromOctave = Math.abs(cents - 1200)
		const isOctave =
			fromOctave <= OCTAVE_FOLD_CENTS &&
			tuning.tuning.every(
				({ frequency }, index) =>
					index === stringIndex ||
					Math.abs(centsOff(pitch, frequency)) >= fromOctave + OCTAVE_MARGIN_CENTS,
			)
		return isOctave ? cents - 1200 : null
	}

	/** May a string about a tone from `pitch` still be ringing? */
	function hasNeighbour(pitch: number, now: number): boolean {
		return struck.some((note) => {
			const away = Math.abs(centsOff(note.pitch, pitch))
			const isClose = away >= NEIGHBOUR_CENTS.from && away <= NEIGHBOUR_CENTS.to
			return isClose && now - note.at < NEIGHBOUR_RINGS_MS
		})
	}

	/** A note has just started at `pitch` */
	function noteStarted(pitch: number, now: number) {
		struck = [...struck.filter(({ at }) => now - at < NEIGHBOUR_RINGS_MS), { pitch, at: now }]
		if (lockedIndex !== null) {
			const cents = centsFromLocked(pitch)
			if (cents === null) {
				// Not the locked string: it carries on if it is sounding, or is still to be plucked
				if (heardAt === null) heardAt = Infinity
				return
			}
			startReading()
			heardAt = cents
		} else {
			const index = nearestString(pitch)
			if (index === stringIndex) startReading()
			else readString(index)
			heardAt = centsOff(pitch, target())
		}
		// Plucked again, the last reading stays on the screen until the new one: it holds from now
		if (lastReadingTime !== null) lastReadingTime = now
		display.stabilityProgress = 0
	}

	/** Is a pitch far from the locked string another string, or its octave, ringing on? */
	function isAnotherRinging(pitch: number): boolean {
		return tuning.tuning.some(
			({ frequency }, index) =>
				index !== stringIndex &&
				(Math.abs(centsOff(pitch, frequency)) <= RINGING_MATCH_CENTS ||
					Math.abs(centsOff(pitch, 2 * frequency)) <= RINGING_MATCH_CENTS),
		)
	}

	/** The frame as cents from the string being read, or null when it is not this string */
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
		const isOther =
			heardAt === null
				? Math.abs(cents) > NEAR_TARGET_CENTS && isAnotherRinging(pitch)
				: Math.abs(cents - heardAt) > MAX_JUMP_CENTS
		if (isOther) {
			counters.ringing++
			return null
		}
		if (fundamentalShare < MIN_FUNDAMENTAL_SHARE) {
			counters.phantom++
			return null
		}
		if (
			harmonicSpread > NEIGHBOUR_SPREAD_CENTS &&
			hasNeighbour(frequencyAt(cents, target()), now)
		) {
			counters.pulled++
			return null
		}
		heardAt = cents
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
			startReading()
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
		inTune =
			recent.length >= MIN_READINGS_IN_TUNE &&
			off <= (inTune ? tolerance + RELEASE_EXTRA_CENTS : tolerance)
		settling.add(filtered, now)
		if (inTune) {
			offSince = null
			// Falling out of tune: the time runs backwards, rather than starting over at every wobble
			inTuneMs = settling.fallsOut(smoothed, tolerance) ? Math.max(0, inTuneMs - dt) : inTuneMs + dt
		} else {
			if (offSince === null) offSince = now
			if (now - offSince >= STABILITY_RESET_MS) inTuneMs = 0
		}
	}

	/**
	 * Chromatic: past half way to the next note, read that one, the needle coming from its far
	 * side. True when it has moved.
	 */
	function followToNextNote(): boolean {
		if (stringIndex === null || smoothed === null) return false
		nextNoteReadings = Math.abs(smoothed) > NEXT_NOTE_CENTS ? nextNoteReadings + 1 : 0
		const next = stringIndex + Math.sign(smoothed)
		if (nextNoteReadings < NEXT_NOTE_READINGS || !tuning.tuning[next]) return false
		const step = centsOff(tuning.tuning[next].frequency, target())
		tunedStrings = new Set()
		stringIndex = next
		const readings = recent.map((cents) => cents - step)
		const needle = smoothed - step
		startReading()
		recent = readings
		smoothed = needle
		heardAt = needle
		return true
	}

	function showReading(clarity: number, now: number) {
		if (smoothed === null || recent.length < MIN_READINGS_IN_TUNE) return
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
		startReading()
		if (isDisplayFrame) {
			lastDisplayTime = now
			display.frequency = null
			display.cents = null
			display.hint = null
			display.stabilityProgress = 0
			display.signalClarity = 0
		}
	}

	function confirmString(index: number) {
		log.add(
			`STRING_CONFIRMED str=${index} at ${(smoothed ?? 0).toFixed(2)}¢ after ${inTuneMs.toFixed(0)}ms in tune`,
		)
		tunedStrings = new Set(tunedStrings).add(index)
		if (tuning.chromatic) return
		if (tunedStrings.size === tuning.tuning.length) {
			// The display keeps the last reading, full ring and all
			allTuned = true
			onAllTuned()
		}
	}

	/** A tuned string that has stayed out of tune as long as it takes to be confirmed */
	function unmarkString(index: number) {
		log.add(`STRING_OUT_OF_TUNE str=${index} at ${(smoothed ?? 0).toFixed(2)}¢`)
		const next = new Set(tunedStrings)
		next.delete(index)
		tunedStrings = next
	}

	function process(frame: AudioFrame, now: number) {
		if (allTuned) return
		if (frame.onset !== null) noteStarted(frame.onset, now)
		const tickMs = lastTick === null ? 0 : Math.min(MAX_TICK_MS, Math.max(0, now - lastTick))
		lastTick = now
		counters.total++
		const isDisplayFrame = now - lastDisplayTime >= DISPLAY_INTERVAL_MS

		const cents = stringIndex === null ? null : read(frame, now)
		if (cents === null) noReading(now, isDisplayFrame)
		else {
			takeReading(cents, trustIn(frame), now, tickMs)
			const moved = tuning.chromatic && followToNextNote()
			if (isDisplayFrame || moved || (inTune && inTuneMs >= cfg.stableMs))
				showReading(frame.clarity, now)
		}

		if (now - lastLogTime >= LOG_INTERVAL_MS) {
			lastLogTime = now
			const s = stringIndex === null ? null : tuning.tuning[stringIndex]
			log.add(
				`t=${(now / 1000).toFixed(2)}s str=${s ? `${s.note}${s.octave}(${s.frequency.toFixed(1)}Hz)` : '-'}` +
					` pitch=${frame.pitch.toFixed(2)}Hz clarity=${frame.clarity.toFixed(3)}` +
					` share=${frame.fundamentalShare.toFixed(2)} spread=${frame.harmonicSpread.toFixed(1)}¢ rms=${frame.rms.toFixed(4)}` +
					` reading=${cents === null ? '-' : `${cents.toFixed(1)}¢`}` +
					` needle=${smoothed === null ? '-' : `${smoothed.toFixed(2)}¢`}` +
					` inTune=${inTune} progress=${(inTuneMs / cfg.stableMs).toFixed(2)}`,
			)
		}

		if (stringIndex === null) return
		const isMarked = tunedStrings.has(stringIndex)
		if (!isMarked && inTune && inTuneMs >= cfg.stableMs) confirmString(stringIndex)
		if (isMarked && offSince !== null && now - offSince >= cfg.stableMs) unmarkString(stringIndex)
	}

	return {
		display,
		get stringIndex() {
			return stringIndex
		},
		get lockedIndex() {
			return lockedIndex
		},
		get targetFrequency() {
			return target()
		},
		get range() {
			return range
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
		toggleLock,
		setTolerance(cents) {
			tolerance = cents
		},
		setTuning(next) {
			tuning = next
			cfg = instrumentConfig(next.category)
			range = rangeOf(next)
			reset()
		},
		reset,
		resetCounters() {
			for (const key of Object.keys(counters) as (keyof TickCounters)[]) counters[key] = 0
		},
	}
}
