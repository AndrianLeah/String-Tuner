/**
 * A virtual instrument and a fake Web Audio API, for testing the real audio chain
 * (useAudioCapture → the pitch detector → the tuning engine, through useTuner) without a
 * microphone or an instrument.
 *
 * The instrument is a sum of decaying partials per pluck (optionally inharmonic, as stiff
 * strings are, and optionally on the move: settling after the pluck, or while a peg is turned),
 * plus the room's noise. A string plucked again stops its own earlier sound, as a real one does.
 * Time is the fake performance.now() of Vitest's timers. Each sample is made once, when it is
 * first heard, so listening again to the same moment gives the same sound.
 */
import { vi } from 'vitest'

export interface PluckOptions {
	/** Harmonic amplitudes, fundamental first. Default: a plucked string, 1/k for k = 1..6 */
	harmonics?: number[]
	/** Seconds for the sound to fall to 1/e. Default 1.2 s (a plucked steel string) */
	decay?: number
	/** Peak amplitude, 0–1. Default 0.3 */
	amplitude?: number
	/** Seconds until the note is stopped (a bow lifted, a string muted). Default: rings out */
	duration?: number
	/** Inharmonicity B of a stiff string: partial k sits at k·f·√(1 + B·k²). Default 0 */
	inharmonicity?: number
	/** The pitch moves this many cents per second (a peg being turned). Default 0 */
	centsPerSecond?: number
	/** Seconds to reach full loudness (a bow). Default 0: a pluck is loud at once */
	attack?: number
	/** The note starts this many cents away and settles, by 1/e every `seconds`. Default: none */
	glide?: { cents: number; seconds: number }
}

export interface InstrumentOptions {
	/** Peak amplitude of the room's white noise, unfiltered. Default 0.004 (−59 dBFS RMS) */
	noise?: number
	/** Default 48000 */
	sampleRate?: number
}

interface Sound {
	start: number
	freq: number
	gains: number[]
	phases: number[]
	decay: number
	amplitude: number
	end: number
	inharmonicity: number
	centsPerSecond: number
	attack: number
	glide: { ratio: number; seconds: number } | null
}

/** Two notes closer than this (cents) are on the same string */
const SAME_STRING_CENTS = 90
/** Samples kept: as many as an AnalyserNode can */
const HISTORY = 32768
/** Seconds a stopped note takes to fall to 1/e */
const RELEASE = 0.03

/** Small deterministic PRNG (mulberry32), so every run hears the same noise and phases. */
function prng(seed: number) {
	let a = seed >>> 0
	return () => {
		a = (a + 0x6d2b79f5) >>> 0
		let t = a
		t = Math.imul(t ^ (t >>> 15), t | 1)
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296
	}
}

export const PLUCKED = [1, 1 / 2, 1 / 3, 1 / 4, 1 / 5, 1 / 6]

export class VirtualInstrument {
	readonly sampleRate: number
	readonly noise: number
	private sounds: Sound[] = []
	/** The last samples made, the newest at the end */
	private history = new Float32Array(HISTORY)
	/** How many samples have been made since time 0 */
	private made = 0
	private random = prng(42)

	constructor(options: InstrumentOptions = {}) {
		this.sampleRate = options.sampleRate ?? 48000
		this.noise = options.noise ?? 0.004
	}

	/** The frequency of `s` at time `t` (seconds) */
	private frequencyAt(s: Sound, t: number) {
		if (s.glide) {
			const elapsed = Math.max(0, t - s.start)
			return s.freq * (1 + s.glide.ratio * Math.exp(-elapsed / s.glide.seconds))
		}
		return s.freq * 2 ** ((s.centsPerSecond * Math.max(0, t - s.start)) / 1200)
	}

	/** Phase (radians, without the partial's own offset) of a partial at `ratio`× the note */
	private phaseAt(s: Sound, ratio: number, t: number) {
		const elapsed = Math.max(0, t - s.start)
		if (s.glide) {
			const { ratio: away, seconds } = s.glide
			const extra = away * seconds * (1 - Math.exp(-elapsed / seconds))
			return 2 * Math.PI * s.freq * ratio * (elapsed + extra)
		}
		if (s.centsPerSecond === 0) return 2 * Math.PI * s.freq * ratio * elapsed
		const k = (s.centsPerSecond * Math.LN2) / 1200
		return (2 * Math.PI * s.freq * ratio * (Math.exp(k * elapsed) - 1)) / k
	}

	pluck(freq: number, options: PluckOptions = {}) {
		const harmonics = options.harmonics ?? PLUCKED
		const start = performance.now() / 1000
		for (const s of this.sounds) {
			if (Math.abs(1200 * Math.log2(s.freq / freq)) < SAME_STRING_CENTS) {
				s.end = Math.min(s.end, start)
			}
		}
		this.sounds.push({
			start,
			freq,
			gains: harmonics,
			phases: harmonics.map(() => this.random() * 2 * Math.PI),
			decay: options.decay ?? 1.2,
			amplitude: options.amplitude ?? 0.3,
			end: start + (options.duration ?? Infinity),
			inharmonicity: options.inharmonicity ?? 0,
			centsPerSecond: options.centsPerSecond ?? 0,
			attack: options.attack ?? 0,
			glide: options.glide
				? { ratio: 2 ** (options.glide.cents / 1200) - 1, seconds: options.glide.seconds }
				: null,
		})
	}

	/** Stop every note at once (all strings muted) */
	mute() {
		const now = performance.now() / 1000
		for (const s of this.sounds) s.end = Math.min(s.end, now)
	}

	/** Envelope of `s` at time `t` (s): attack, decay while it rings, a quick release once stopped. */
	private envelope(s: Sound, t: number) {
		if (t < s.start) return 0
		const played = Math.min(t, s.end) - s.start
		const swell = s.attack > 0 ? Math.min(1, played / s.attack) : 1
		const ringing = swell * s.amplitude * Math.exp(-played / s.decay)
		return t <= s.end ? ringing : ringing * Math.exp(-(t - s.end) / RELEASE)
	}

	/** Fill `buffer` with the samples that end now, as AnalyserNode.getFloatTimeDomainData does. */
	fill(buffer: Float32Array) {
		const now = Math.round((performance.now() / 1000) * this.sampleRate)
		const missing = Math.min(HISTORY, now - this.made)
		if (missing > 0) {
			this.history.copyWithin(0, missing)
			this.make(this.history.subarray(HISTORY - missing), now)
			this.made = now
		}
		buffer.set(this.history.subarray(HISTORY - buffer.length))
	}

	/** Make the samples of `buffer`, the last of them number `newest` since time 0 */
	private make(buffer: Float32Array, newest: number) {
		const sr = this.sampleRate
		const now = newest / sr
		const n = buffer.length
		const first = now - (n - 1) / sr
		this.sounds = this.sounds.filter((s) => {
			const over = this.envelope(s, now) <= 1e-4 && now > s.start + s.attack
			return !over || this.envelope(s, first) > 1e-4
		})

		for (let i = 0; i < n; i++) buffer[i] = (this.random() - 0.5) * this.noise

		const BLOCK = 64
		for (const s of this.sounds) {
			const from = Math.max(0, Math.ceil((s.start - first) * sr))
			if (from >= n) continue
			for (let k = 0; k < s.gains.length; k++) {
				const ratio = (k + 1) * Math.sqrt(1 + s.inharmonicity * (k + 1) ** 2)
				// Envelope and frequency change slowly: compute them every 64 samples
				// and rotate a phasor in between instead of calling Math.sin for every sample
				for (let b = from; b < n; b += BLOCK) {
					const t = first + b / sr
					const f = this.frequencyAt(s, t) * ratio
					const gain = s.gains[k] * this.envelope(s, t)
					if (gain < 1e-6) continue
					const w = (2 * Math.PI * f) / sr
					const cw = Math.cos(w)
					const sw = Math.sin(w)
					const phase = this.phaseAt(s, ratio, t) + s.phases[k]
					let re = Math.cos(phase)
					let im = Math.sin(phase)
					const end = Math.min(n, b + BLOCK)
					for (let i = b; i < end; i++) {
						buffer[i] += gain * im
						const r = re * cw - im * sw
						im = re * sw + im * cw
						re = r
					}
				}
			}
		}
	}
}

/**
 * Replace the browser APIs useAudioCapture uses with ones that listen to `instrument`.
 * Call after vi.useFakeTimers(); undo with vi.unstubAllGlobals().
 */
/** An oscillator that only remembers when it was told to start and to stop */
class FakeTone {
	frequency = { value: 0 }
	#from = Number.POSITIVE_INFINITY
	#to = Number.POSITIVE_INFINITY
	setPeriodicWave() {}
	connect() {}
	disconnect() {}
	start(at: number) {
		this.#from = at
	}
	stop(at: number) {
		this.#to = at
	}
	/** Not told to stop yet */
	get playing() {
		return this.#to === Number.POSITIVE_INFINITY
	}
	audible(at: number) {
		return at >= this.#from && at < this.#to
	}
}

export function installFakeAudio(instrument: VirtualInstrument) {
	/** The microphone's track: `endTrack` is what a headset pulled out does to it, `muted` a call */
	const track = Object.assign(new EventTarget(), { stop() {}, muted: false })
	class FakeNode {
		connect() {}
	}
	class FakeAnalyser extends FakeNode {
		fftSize = 2048
		getFloatTimeDomainData(buffer: Float32Array) {
			if (context.state === 'running') {
				instrument.fill(buffer)
				clock.frozen = buffer.slice()
			} else {
				buffer.set(clock.frozen)
			}
		}
	}
	/**
	 * What the tests see of the sound's own clock, which a locked phone or a call stops: while it
	 * is not running, the analyser gives the same samples over and over
	 */
	const context = { state: 'running', resume: vi.fn(async () => {}) }
	const clock = { now: 0, frozen: new Float32Array(0) }
	/** Tones the app has played, in order */
	const tones: FakeTone[] = []
	class FakeAudioContext {
		get state() {
			return context.state
		}
		get currentTime() {
			if (context.state === 'running') clock.now = performance.now() / 1000
			return clock.now
		}
		resume = context.resume
		sampleRate = instrument.sampleRate
		createAnalyser() {
			return new FakeAnalyser()
		}
		createMediaStreamSource() {
			return new FakeNode()
		}
		destination = new FakeNode()
		createPeriodicWave() {}
		createGain() {
			return Object.assign(new FakeNode(), {
				gain: {
					setValueAtTime() {},
					linearRampToValueAtTime() {},
					cancelScheduledValues() {},
				},
			})
		}
		createOscillator() {
			const tone = new FakeTone()
			tones.push(tone)
			return tone
		}
		close() {
			return Promise.resolve()
		}
	}
	vi.stubGlobal('AudioContext', FakeAudioContext)
	vi.stubGlobal('navigator', {
		language: 'en',
		mediaDevices: { getUserMedia: async () => ({ getTracks: () => [track] }) },
	})
	vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) =>
		setTimeout(() => cb(performance.now()), 16),
	)
	vi.stubGlobal('cancelAnimationFrame', (id: ReturnType<typeof setTimeout>) => clearTimeout(id))
	return { endTrack: () => track.dispatchEvent(new Event('ended')), track, context, tones }
}
