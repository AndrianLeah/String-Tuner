/**
 * A tuning session on the virtual instrument: the real useTuner over the fake Web Audio API,
 * advanced 16 ms at a time so that nothing shown on the way is missed. Call after
 * vi.useFakeTimers(); undo with vi.unstubAllGlobals().
 */
import { vi } from 'vitest'
import { ref } from 'vue'
import { useTuner } from '../composables/useTuner'
import type { TuningPreset } from '../data/tunings'
import {
	installFakeAudio,
	VirtualInstrument,
	type InstrumentOptions,
	type PluckOptions,
} from './virtualInstrument'

const TICK_MS = 16
/** The session before this one: stopped when the next opens, or it would go on listening */
let previous: { stop(): void } | null = null

export async function openTuner(tuning: TuningPreset, room: InstrumentOptions = {}) {
	const instrument = new VirtualInstrument(room)
	const { context, track } = installFakeAudio(instrument)
	previous?.stop()
	const active = ref(tuning)
	const toleranceCents = ref(3)
	const tuner = useTuner(active, toleranceCents)
	previous = tuner
	await tuner.start()

	/** What the screen shows at one moment */
	const see = () => ({
		string: tuner.stringIndex.value,
		hint: tuner.hint.value,
		cents: tuner.needleCents.value,
		progress: tuner.stabilityProgress.value,
		tuned: tuner.tunedStrings.value.size,
	})
	/** Let `ms` pass; everything the screen showed on the way, each with its time */
	function run(ms: number) {
		const seen: (ReturnType<typeof see> & { after: number })[] = []
		for (let t = TICK_MS; t <= ms; t += TICK_MS) {
			vi.advanceTimersByTime(TICK_MS)
			seen.push({ after: t, ...see() })
		}
		return seen
	}
	/** Let time pass until `done`, for at most `ms`; the ms it took, or null */
	function runUntil(done: () => boolean, ms: number): number | null {
		for (let t = TICK_MS; t <= ms; t += TICK_MS) {
			vi.advanceTimersByTime(TICK_MS)
			if (done()) return t
		}
		return null
	}
	return {
		active,
		toleranceCents,
		tuner,
		instrument,
		/** The sound's own clock, and the microphone's track */
		context,
		track,
		run,
		runUntil,
		/** Pluck string `index`, `cents` away from where it should be */
		pluck(index: number, { cents = 0, ...sound }: PluckOptions & { cents?: number } = {}) {
			instrument.pluck(tuning.tuning[index].frequency * 2 ** (cents / 1200), sound)
		},
	}
}
