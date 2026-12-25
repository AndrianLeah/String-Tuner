/**
 * useAudioCapture — owns the Web Audio API lifecycle.
 *
 * Responsibilities:
 *   - Request the microphone, without the browser's voice processing (src/tuner/micConstraints.ts)
 *   - Create/destroy AudioContext, AnalyserNode, MediaStreamSource
 *   - Run the requestAnimationFrame tick loop at ~60fps
 *   - Low-pass the sound around the string (src/tuner/filter.ts), gate silence against the
 *     room's own noise level, run the pitch detector, deliver one AudioFrame per tick
 *   - Say what is wrong when the microphone cannot be opened, or stops by itself, with or
 *     without a word (src/tuner/soundWatch.ts)
 *   - Tell when a note starts (src/tuner/pluck.ts), and wait until the analysis holds only that
 *     note before giving its pitch
 *
 * Knows nothing about tunings, cents or UI state: only where new notes may be (`setRange`) and
 * the frequency it should listen around (`setTarget`), which aims the low-pass filter and plans
 * the analysis (src/tuner/detector.ts).
 */
import { readonly, ref } from 'vue'
import {
	createPitchDetector,
	lowPassCutoff,
	MAX_RAW_LENGTH,
	planAnalysis,
	type AnalysisPlan,
} from '../tuner/detector'
import { FILTER_WARM_UP, lowPass } from '../tuner/filter'
import { MIC_CONSTRAINTS } from '../tuner/micConstraints'
import { createPluckFinder, type PitchRange, type PluckFinder } from '../tuner/pluck'
import { createSoundWatch } from '../tuner/soundWatch'

/**
 * Minimum ms between ticks. 16ms ≈ 60fps: fast enough to follow a peg being turned. The
 * engine throttles what the UI sees to ~30fps on its own.
 */
const TICK_INTERVAL_MS = 16
/** Before anything is known: the strings of a guitar, a fourth or so beyond either end */
const DEFAULT_TARGET_HZ = 82.41
const DEFAULT_RANGE: PitchRange = { lowHz: 62, highHz: 440 }
/**
 * With other strings ringing, a new note is read once it fills the analysis, or nearly: the
 * oldest 40 ms count for little, and the note began a little before it was told
 */
const NOTE_FILLS_EARLY_MS = 40
/**
 * Below this RMS (−60 dBFS) a frame is silence whatever the room. Low enough for an unplugged
 * electric guitar or a far phone microphone; the detector's clarity tells noise apart above it.
 */
const MIN_GATE_RMS = 0.001
/** A frame must be this much louder than the room's noise level (×2 = +6 dB) to be analysed */
const GATE_OVER_NOISE = 2
/** Frames less clear than this are noise, and teach the gate the room's level */
const NOISE_CLARITY = 0.5
/**
 * The noise level follows quieter frames quickly and louder unpitched ones slowly (dB per
 * tick): a pause between notes lowers it at once, a fan or traffic raises it over seconds.
 */
const NOISE_FALL_RATE = 0.25
const NOISE_RISE_DB_PER_TICK = 0.05

export interface AudioFrame {
	/**
	 * Pitch found, Hz, to a fraction of a cent; 0 when there is none: silence, noise, or the
	 * first moments of a note, before it can be measured precisely
	 */
	pitch: number
	/** 0–1: how clearly pitched the sound is (the NSDF peak); 0 with no pitch */
	clarity: number
	/** 0–1: share of the sound's energy at the pitch and its octave (see PitchEstimate) */
	fundamentalShare: number
	/** Cents between the pitch on the fundamental and on the 2nd harmonic (see PitchEstimate) */
	harmonicSpread: number
	/** RMS level of the filtered input analysed */
	rms: number
	/** Pitch (Hz, to a fraction of a semitone) of a note that has just started; null otherwise */
	onset: number | null
}

const SILENT = {
	pitch: 0,
	clarity: 0,
	fundamentalShare: 0,
	harmonicSpread: Infinity,
	onset: null,
}

/**
 * Why there is no sound: refused, none there, taken by another app, anything else; or it had
 * started, and is gone or gives nothing at all
 */
export type MicProblem = 'blocked' | 'missing' | 'busy' | 'failed' | 'lost' | 'silent'

const PROBLEMS: Record<string, MicProblem> = {
	NotAllowedError: 'blocked',
	SecurityError: 'blocked',
	NotFoundError: 'missing',
	OverconstrainedError: 'missing',
	NotReadableError: 'busy',
	AbortError: 'busy',
}
const problemOf = (error: unknown): MicProblem =>
	(error instanceof Error && PROBLEMS[error.name]) || 'failed'

export function useAudioCapture() {
	const isCapturing = ref(false)
	const problem = ref<MicProblem | null>(null)

	let audioCtx: AudioContext | null = null
	let analyser: AnalyserNode | null = null
	let stream: MediaStream | null = null
	let animationId: number | null = null
	/** The newest samples as the microphone gave them, and the same through the low-pass filter */
	const raw = new Float32Array(MAX_RAW_LENGTH)
	const filtered = new Float32Array(MAX_RAW_LENGTH)
	let plan: AnalysisPlan | null = null
	let targetHz = DEFAULT_TARGET_HZ
	let range = DEFAULT_RANGE
	let finder: PluckFinder | null = null
	let look = createSoundWatch()
	/** Until when (ms) a new note is too young to be read */
	let youngUntil = 0
	let onTick: ((frame: AudioFrame) => void) | null = null
	let lastTickTime = 0
	/** The room's noise level, dBFS */
	let noiseDb = 20 * Math.log10(MIN_GATE_RMS)
	const detector = createPitchDetector()

	/** Plan the analysis for `targetHz` */
	function applyTarget() {
		if (audioCtx) plan = planAnalysis(targetHz, audioCtx.sampleRate)
	}

	function applyRange() {
		if (audioCtx) finder = createPluckFinder(range, audioCtx.sampleRate)
	}

	function trackNoise(rms: number) {
		const db = 20 * Math.log10(Math.max(rms, 1e-9))
		noiseDb +=
			db < noiseDb
				? (db - noiseDb) * NOISE_FALL_RATE
				: Math.min(db - noiseDb, NOISE_RISE_DB_PER_TICK)
	}

	function tick(timestamp: number) {
		if (!analyser || !plan || !finder || !audioCtx) return
		animationId = requestAnimationFrame(tick)
		if (timestamp - lastTickTime < TICK_INTERVAL_MS) return
		lastTickTime = timestamp
		analyser.getFloatTimeDomainData(raw)

		const muted = stream?.getTracks().some((track) => track.muted) ?? false
		const health = look({ clock: audioCtx.currentTime, muted, samples: raw }, timestamp)
		if (health === 'lost' || health === 'silent') return onLost(health)
		if (health === 'frozen') {
			wakeUp()
			// Time goes on without a sound: what was being read ends, as in a silence
			onTick?.({ ...SILENT, rms: 0 })
			return
		}

		// At 3× the string: the fundamental and first harmonics pass, the upper harmonics that
		// mislead period detection are damped, and the detector can decimate without aliasing
		const from = MAX_RAW_LENGTH - plan.rawLength
		const cutoff = lowPassCutoff(targetHz)
		lowPass(raw, Math.max(0, from - FILTER_WARM_UP), cutoff, plan.sampleRate, filtered)

		// RMS of the samples about to be analysed (the newest ones)
		let sumSq = 0
		for (let i = from; i < MAX_RAW_LENGTH; i++) sumSq += filtered[i] * filtered[i]
		const rms = Math.sqrt(sumSq / plan.rawLength)

		const { onset, starting, alone } = finder.hear(raw, timestamp)
		if (onset !== null) {
			// Told first: it may aim the analysis at another string, with another length
			onTick?.({ ...SILENT, rms, onset })
			const fills = (plan.rawLength / plan.sampleRate) * 1000 - NOTE_FILLS_EARLY_MS
			youngUntil = alone ? timestamp : timestamp + fills
			return
		}

		// Silence: below the absolute floor, or not clearly above the room's noise
		const gate = Math.max(MIN_GATE_RMS, GATE_OVER_NOISE * 10 ** (noiseDb / 20))
		if (rms < gate) {
			trackNoise(rms)
			onTick?.({ ...SILENT, rms })
			return
		}

		const estimate = detector.analyze(filtered, plan)
		if (!estimate || estimate.clarity < NOISE_CLARITY) trackNoise(rms)
		const canRead = !starting && timestamp >= youngUntil
		onTick?.(
			estimate
				? {
						pitch: canRead && estimate.refined ? estimate.frequency : 0,
						clarity: estimate.clarity,
						fundamentalShare: estimate.fundamentalShare,
						harmonicSpread: estimate.harmonicSpread,
						rms,
						onset: null,
					}
				: { ...SILENT, rms },
		)
	}

	/** A locked phone, or another app, stops the sound's clock: start it again when we are back */
	function wakeUp() {
		if (document.visibilityState !== 'visible' || audioCtx?.state === 'running') return
		void audioCtx?.resume().catch(() => {})
	}

	/** A call came in, the headset was pulled out: the microphone is gone without our asking */
	function onLost(how: 'lost' | 'silent') {
		stopCapture()
		problem.value = how
	}
	const onEnded = () => onLost('lost')

	async function startCapture(
		tickCallback: (frame: AudioFrame) => void,
		options?: { targetHz?: number; range?: PitchRange },
	): Promise<void> {
		problem.value = null
		onTick = tickCallback
		if (options?.targetHz) targetHz = options.targetHz
		if (options?.range) range = options.range
		try {
			// Created before the permission prompt, while the tap that started it still counts
			// as a user gesture: Safari keeps an AudioContext created later suspended.
			const ctx = new AudioContext({ latencyHint: 'interactive' })
			audioCtx = ctx
			stream = await navigator.mediaDevices.getUserMedia(MIC_CONSTRAINTS)
			for (const track of stream.getTracks()) track.addEventListener('ended', onEnded)
			if (ctx.state === 'suspended') void ctx.resume().catch(() => {})

			analyser = ctx.createAnalyser()
			analyser.smoothingTimeConstant = 0
			analyser.fftSize = MAX_RAW_LENGTH
			ctx.createMediaStreamSource(stream).connect(analyser)
			applyTarget()
			applyRange()
			look = createSoundWatch()
			youngUntil = 0

			if (typeof document !== 'undefined') document.addEventListener('visibilitychange', wakeUp)
			isCapturing.value = true
			lastTickTime = 0
			noiseDb = 20 * Math.log10(MIN_GATE_RMS)
			animationId = requestAnimationFrame(tick)
		} catch (e) {
			stopCapture()
			problem.value = problemOf(e)
		}
	}

	function stopCapture() {
		if (animationId !== null) {
			cancelAnimationFrame(animationId)
			animationId = null
		}
		for (const track of stream?.getTracks() ?? []) {
			track.removeEventListener('ended', onEnded)
			track.stop()
		}
		if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', wakeUp)
		void audioCtx?.close().catch(() => {})
		audioCtx = null
		analyser = null
		stream = null
		plan = null
		finder = null
		onTick = null
		isCapturing.value = false
	}

	/** Listen around `hz`: call when the string being read changes. */
	function setTarget(hz: number) {
		if (!(hz > 0)) return
		targetHz = hz
		applyTarget()
	}

	/** Listen for new notes in `next`: call when the tuning changes. */
	function setRange(next: PitchRange) {
		range = next
		applyRange()
	}

	return {
		isCapturing: readonly(isCapturing),
		problem: readonly(problem),
		startCapture,
		stopCapture,
		setTarget,
		setRange,
	}
}
