import { onScopeDispose, readonly, ref } from 'vue'

/** How loud each overtone is, from the string's own frequency up: a phone's small speaker cannot
 * give a low E, but it gives its overtones, and the ear puts the note together */
const HARMONICS = [1, 0.6, 0.4, 0.25, 0.15, 0.1]
const VOLUME = 0.5
const IN_S = 0.02
const OUT_S = 0.08
/** Left on, it stops by itself */
const LONGEST_MS = 20_000

/** Plays the note a string should have, one at a time */
export function useReferenceTone() {
	/** The string that plays */
	const playing = ref<number | null>(null)
	let context: AudioContext | null = null
	let fadeOut: (() => void) | null = null
	let limit: ReturnType<typeof setTimeout> | undefined

	function end() {
		clearTimeout(limit)
		fadeOut?.()
		fadeOut = null
		playing.value = null
	}

	function play(id: number, hz: number) {
		end()
		context ??= new AudioContext()
		const sound = context
		if (sound.state !== 'running') void sound.resume()
		const imaginary = new Float32Array([0, ...HARMONICS])
		const tone = sound.createOscillator()
		tone.setPeriodicWave(sound.createPeriodicWave(new Float32Array(imaginary.length), imaginary))
		tone.frequency.value = hz
		const volume = sound.createGain()
		tone.connect(volume)
		volume.connect(sound.destination)
		volume.gain.setValueAtTime(0, sound.currentTime)
		volume.gain.linearRampToValueAtTime(VOLUME, sound.currentTime + IN_S)
		tone.start(sound.currentTime)

		fadeOut = () => {
			const now = sound.currentTime
			volume.gain.cancelScheduledValues(now)
			volume.gain.setValueAtTime(VOLUME, now)
			volume.gain.linearRampToValueAtTime(0, now + OUT_S)
			tone.stop(now + OUT_S)
		}
		playing.value = id
		limit = setTimeout(end, LONGEST_MS)
	}

	/** Resolves when nothing can be heard any more */
	async function stop() {
		if (playing.value === null) return
		end()
		await new Promise((silent) => setTimeout(silent, OUT_S * 1000))
	}

	function onVisibility() {
		if (document.visibilityState === 'hidden') end()
	}
	document.addEventListener('visibilitychange', onVisibility)

	onScopeDispose(() => {
		document.removeEventListener('visibilitychange', onVisibility)
		end()
		void context?.close()
		context = null
	})

	return { playing: readonly(playing), play, stop }
}
