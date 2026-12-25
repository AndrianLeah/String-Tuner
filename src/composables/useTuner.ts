/**
 * useTuner — connects the tuning engine (src/tuner/engine.ts) to the microphone and to Vue.
 *
 * Audio capture is delegated to useAudioCapture, the analysis to the engine; this composable
 * feeds one to the other, mirrors the engine's state into read-only refs for the UI, aims the
 * capture at the string being read, and stops on its own once every string is in tune.
 */
import { readonly, ref, watch, type Ref } from 'vue'
import type { TuningPreset } from '../data/tunings'
import { ACCEPT_CENTS, createTunerEngine, type TunerHint } from '../tuner/engine'
import { createSessionLog } from '../tuner/sessionLog'
import { useScreenOn } from './useScreenOn'
import { useAudioCapture, type AudioFrame, type MicProblem } from './useAudioCapture'

export type { MicProblem, TunerHint }

/** How long (ms) to show the all-tuned banner before auto-stopping */
const ALL_TUNED_RESET_MS = 2000
/** The level shown runs from this quiet to this loud (dBFS) */
const LEVEL_MIN_DB = -60
const LEVEL_MAX_DB = -10

export function useTuner(
	activeTuning: Ref<TuningPreset>,
	toleranceCents: Ref<number> = ref(ACCEPT_CENTS),
) {
	const { isCapturing, problem, startCapture, stopCapture, setTarget, setRange } = useAudioCapture()

	useScreenOn(isCapturing)

	const log = createSessionLog()
	let allTunedResetTimer: ReturnType<typeof setTimeout> | null = null
	const engine = createTunerEngine(activeTuning.value, {
		log,
		// All strings tuned — show the banner, then stop.
		onAllTuned() {
			allTunedResetTimer = setTimeout(() => {
				allTunedResetTimer = null
				stop()
			}, ALL_TUNED_RESET_MS)
		},
	})

	// --- Reactive state for the UI, copied from the engine after each change ---
	const frequency = ref<number | null>(null)
	const stringIndex = ref<number | null>(null)
	const lockedIndex = ref<number | null>(null)
	const cents = ref<number | null>(null)
	const hint = ref<TunerHint>(null)
	const stabilityProgress = ref<number>(0)
	const tunedStrings = ref<Set<number>>(new Set())
	const allTuned = ref(false)
	const needleCents = ref<number | null>(null)
	const signalClarity = ref(0)
	/** 0–1: how loud the sound is */
	const level = ref(0)

	/** The frequency the capture is listening around */
	let aimedAt = 0

	function sync() {
		const d = engine.display
		frequency.value = d.frequency
		cents.value = d.cents
		hint.value = d.hint
		stabilityProgress.value = d.stabilityProgress
		needleCents.value = d.needleCents
		signalClarity.value = d.signalClarity
		stringIndex.value = engine.stringIndex
		lockedIndex.value = engine.lockedIndex
		tunedStrings.value = engine.tunedStrings as Set<number>
		allTuned.value = engine.allTuned
		// Aim the capture at the string being read as soon as it changes, frame-exact
		if (engine.targetFrequency !== aimedAt) {
			aimedAt = engine.targetFrequency
			setTarget(aimedAt)
		}
	}

	// Another tuning, its instrument's settings, from the start; listening carries on
	watch(activeTuning, (next) => {
		engine.setTuning(next)
		setRange(engine.range)
		resetState()
	})

	// How near counts as in tune: at once, on the string being tuned
	watch(toleranceCents, engine.setTolerance, { immediate: true })

	// The microphone went away while listening: the session is over
	watch(
		problem,
		(now) => {
			if (now === 'lost' || now === 'silent') stop()
		},
		{ flush: 'sync' },
	)

	function clearAllTunedTimer() {
		if (allTunedResetTimer !== null) {
			clearTimeout(allTunedResetTimer)
			allTunedResetTimer = null
		}
	}

	function resetState() {
		engine.reset()
		clearAllTunedTimer()
		level.value = 0
		sync()
	}

	function processTick(frame: AudioFrame) {
		engine.process(frame, performance.now())
		const db = 20 * Math.log10(Math.max(frame.rms, 1e-9))
		level.value = Math.min(1, Math.max(0, (db - LEVEL_MIN_DB) / (LEVEL_MAX_DB - LEVEL_MIN_DB)))
		sync()
	}

	/** Read only this string, or any again if it was locked. Once all are in tune: keep listening. */
	function toggleLock(index: number) {
		clearAllTunedTimer()
		engine.toggleLock(index)
		sync()
	}

	async function start() {
		log.clear()
		engine.resetCounters()
		const cfg = engine.config
		log.add(
			`=== TUNER SESSION START === instrument=${activeTuning.value.category} tuning=${activeTuning.value.name}`,
		)
		log.add(
			`cfg: stableMs=${cfg.stableMs} clarityThreshold=${cfg.clarityThreshold} sustainClarity=${cfg.sustainClarity}`,
		)
		resetState()
		await startCapture(processTick, { targetHz: engine.targetFrequency, range: engine.range })
	}

	function stop() {
		stopCapture()
		const c = engine.counters
		log.add(`=== TUNER SESSION STOP ===`)
		log.add(
			`ticks: total=${c.total} hasSignal=${c.hasSignal} octaveFolded=${c.octaveFolded} silence=${c.silence} unclear=${c.unclear} pulled=${c.pulled} offRange=${c.offRange} ringing=${c.ringing} phantom=${c.phantom}`,
		)
		log.add(
			`tunedStrings=${[...engine.tunedStrings].join(',') || 'none'} allTuned=${engine.allTuned}`,
		)
		log.print()
		resetState()
	}

	return {
		isListening: isCapturing,
		frequency: readonly(frequency),
		stringIndex: readonly(stringIndex),
		lockedIndex: readonly(lockedIndex),
		cents: readonly(cents),
		needleCents: readonly(needleCents),
		hint: readonly(hint),
		stabilityProgress: readonly(stabilityProgress),
		tunedStrings: readonly(tunedStrings),
		allTuned: readonly(allTuned),
		problem,
		signalClarity: readonly(signalClarity),
		level: readonly(level),
		start,
		stop,
		toggleLock,
	}
}
