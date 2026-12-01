/**
 * useAudioCapture — owns the Web Audio API lifecycle.
 *
 * Responsibilities:
 *   - Request the microphone, with the browser's voice processing (echo cancellation, noise
 *     suppression, automatic gain) turned off: tuned for speech, it fades out a sustained note
 *     as if it were noise and keeps changing the level
 *   - Create/destroy AudioContext, BiquadFilterNode, AnalyserNode, MediaStreamSource
 *   - Run the requestAnimationFrame tick loop at ~60fps
 *   - Gate silence against the room's own noise level, run the pitch detector, deliver one
 *     AudioFrame per tick
 *
 * Knows nothing about tunings, cents or UI state: only the frequency it should listen around
 * (`setTarget`), which aims the low-pass filter and plans the analysis (src/tuner/detector.ts).
 */
import { readonly, ref } from 'vue'
import {
	createPitchDetector,
	lowPassCutoff,
	MAX_RAW_LENGTH,
	planAnalysis,
	type AnalysisPlan,
} from '../tuner/detector'

/**
 * Minimum ms between ticks. 16ms ≈ 60fps: fast enough to follow a peg being turned. The
 * engine throttles what the UI sees to ~30fps on its own.
 */
const TICK_INTERVAL_MS = 16
/** Before the first string is known: the low E of a guitar */
const DEFAULT_TARGET_HZ = 82.41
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
}

const SILENT = { pitch: 0, clarity: 0, fundamentalShare: 0, harmonicSpread: Infinity }

function nextPowerOfTwo(n: number): number {
	let p = 32
	while (p < n) p <<= 1
	return p
}

export function useAudioCapture() {
	const isCapturing = ref(false)
	const captureError = ref<string | null>(null)

	let audioCtx: AudioContext | null = null
	let analyser: AnalyserNode | null = null
	let lpf: BiquadFilterNode | null = null
	let stream: MediaStream | null = null
	let animationId: number | null = null
	let input: Float32Array<ArrayBuffer> | null = null
	let plan: AnalysisPlan | null = null
	let targetHz = DEFAULT_TARGET_HZ
	let onTick: ((frame: AudioFrame) => void) | null = null
	let lastTickTime = 0
	/** The room's noise level, dBFS */
	let noiseDb = 20 * Math.log10(MIN_GATE_RMS)
	const detector = createPitchDetector()

	/** Size the analysis, the analyser and the filter for `targetHz` */
	function applyTarget() {
		if (!audioCtx || !analyser || !lpf) return
		plan = planAnalysis(targetHz, audioCtx.sampleRate)
		const size = Math.min(MAX_RAW_LENGTH, nextPowerOfTwo(plan.rawLength))
		if (analyser.fftSize !== size || input?.length !== size) {
			analyser.fftSize = size
			input = new Float32Array(size) as Float32Array<ArrayBuffer>
		}
		lpf.frequency.value = lowPassCutoff(targetHz)
	}

	function trackNoise(rms: number) {
		const db = 20 * Math.log10(Math.max(rms, 1e-9))
		noiseDb +=
			db < noiseDb
				? (db - noiseDb) * NOISE_FALL_RATE
				: Math.min(db - noiseDb, NOISE_RISE_DB_PER_TICK)
	}

	function tick(timestamp: number) {
		if (!analyser || !input || !plan) return
		animationId = requestAnimationFrame(tick)
		if (timestamp - lastTickTime < TICK_INTERVAL_MS) return
		lastTickTime = timestamp
		analyser.getFloatTimeDomainData(input)

		// RMS of the samples about to be analysed (the newest ones)
		let sumSq = 0
		const from = Math.max(0, input.length - plan.rawLength)
		for (let i = from; i < input.length; i++) sumSq += input[i] * input[i]
		const rms = Math.sqrt(sumSq / (input.length - from))

		// Silence: below the absolute floor, or not clearly above the room's noise
		const gate = Math.max(MIN_GATE_RMS, GATE_OVER_NOISE * 10 ** (noiseDb / 20))
		if (rms < gate) {
			trackNoise(rms)
			onTick?.({ ...SILENT, rms })
			return
		}

		const estimate = detector.analyze(input, plan)
		if (!estimate || estimate.clarity < NOISE_CLARITY) trackNoise(rms)
		onTick?.(
			estimate
				? {
						pitch: estimate.refined ? estimate.frequency : 0,
						clarity: estimate.clarity,
						fundamentalShare: estimate.fundamentalShare,
						harmonicSpread: estimate.harmonicSpread,
						rms,
					}
				: { ...SILENT, rms },
		)
	}

	async function startCapture(
		tickCallback: (frame: AudioFrame) => void,
		options?: { targetHz?: number },
	): Promise<void> {
		captureError.value = null
		onTick = tickCallback
		if (options?.targetHz) targetHz = options.targetHz
		try {
			// Created before the permission prompt, while the tap that started it still counts
			// as a user gesture: Safari keeps an AudioContext created later suspended.
			const ctx = new AudioContext({ latencyHint: 'interactive' })
			audioCtx = ctx
			stream = await navigator.mediaDevices.getUserMedia({
				audio: {
					echoCancellation: false,
					noiseSuppression: false,
					autoGainControl: false,
					channelCount: 1,
				},
				video: false,
			})
			if (ctx.state === 'suspended') void ctx.resume().catch(() => {})

			// ── Low-pass filter ───────────────────────────────────────────────────
			// Between the microphone and the analyser, at 3× the string (setTarget): the
			// fundamental and first harmonics pass, the upper harmonics that mislead period
			// detection are damped, and the detector can decimate without aliasing.
			lpf = ctx.createBiquadFilter()
			lpf.type = 'lowpass'
			lpf.Q.value = Math.SQRT1_2 // Butterworth — flat passband, no resonance peak

			analyser = ctx.createAnalyser()
			analyser.smoothingTimeConstant = 0
			const source = ctx.createMediaStreamSource(stream)
			source.connect(lpf)
			lpf.connect(analyser)
			applyTarget()

			isCapturing.value = true
			lastTickTime = 0
			noiseDb = 20 * Math.log10(MIN_GATE_RMS)
			animationId = requestAnimationFrame(tick)
		} catch (e) {
			stopCapture()
			onTick = null
			captureError.value = e instanceof Error ? e.message : 'Microphone access denied'
		}
	}

	function stopCapture() {
		if (animationId !== null) {
			cancelAnimationFrame(animationId)
			animationId = null
		}
		stream?.getTracks().forEach((t) => t.stop())
		void audioCtx?.close().catch(() => {})
		audioCtx = null
		analyser = null
		lpf = null
		stream = null
		input = null
		plan = null
		onTick = null
		isCapturing.value = false
	}

	/** Listen around `hz`: call when the string being tuned changes. */
	function setTarget(hz: number) {
		if (!(hz > 0)) return
		targetHz = hz
		applyTarget()
	}

	return {
		isCapturing: readonly(isCapturing),
		captureError: readonly(captureError),
		startCapture,
		stopCapture,
		setTarget,
	}
}
