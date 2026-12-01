/**
 * A virtual instrument and a fake Web Audio API, for testing the real audio chain
 * (useAudioCapture → the pitch detector → the tuning engine, through useTuner) without a
 * microphone or an instrument.
 *
 * The instrument is a sum of decaying partials per pluck (optionally inharmonic, as stiff
 * strings are, and optionally gliding, as while a peg is turned), plus the room's noise. The
 * fake low-pass filter shapes each partial with the magnitude of a 2nd-order Butterworth at the
 * cutoff the capture sets, as the real BiquadFilterNode would.
 * Time is the fake performance.now() of Vitest's timers.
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
}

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
	/** Set by the fake BiquadFilterNode: the capture moves it with the string being tuned */
	lowPassHz = 300
	private sounds: Sound[] = []
	private random = prng(42)

	constructor(options: InstrumentOptions = {}) {
		this.sampleRate = options.sampleRate ?? 48000
		this.noise = options.noise ?? 0.004
	}

	/** The frequency of `s` at time `t` (seconds) */
	private frequencyAt(s: Sound, t: number) {
		return s.freq * 2 ** ((s.centsPerSecond * Math.max(0, t - s.start)) / 1200)
	}

	/** Phase (radians, without the partial's own offset) of a partial at `ratio`× the note */
	private phaseAt(s: Sound, ratio: number, t: number) {
		const elapsed = Math.max(0, t - s.start)
		if (s.centsPerSecond === 0) return 2 * Math.PI * s.freq * ratio * elapsed
		const k = (s.centsPerSecond * Math.LN2) / 1200
		return (2 * Math.PI * s.freq * ratio * (Math.exp(k * elapsed) - 1)) / k
	}

	pluck(freq: number, options: PluckOptions = {}) {
		const harmonics = options.harmonics ?? PLUCKED
		const start = performance.now() / 1000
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
		})
	}

	/** Stop every note at once (all strings muted) */
	mute() {
		const now = performance.now() / 1000
		for (const s of this.sounds) s.end = Math.min(s.end, now)
	}

	/** Envelope of `s` at time `t` (seconds): decay while it rings, a quick release once stopped. */
	private envelope(s: Sound, t: number) {
		if (t < s.start) return 0
		const ringing = s.amplitude * Math.exp(-(Math.min(t, s.end) - s.start) / s.decay)
		return t <= s.end ? ringing : ringing * Math.exp(-(t - s.end) / RELEASE)
	}

	/** Fill `buffer` with the samples that end now, as AnalyserNode.getFloatTimeDomainData does. */
	fill(buffer: Float32Array) {
		const sr = this.sampleRate
		const now = performance.now() / 1000
		const n = buffer.length
		const first = now - (n - 1) / sr
		this.sounds = this.sounds.filter((s) => this.envelope(s, now) > 1e-4 || now < s.start)

		for (let i = 0; i < n; i++) buffer[i] = (this.random() - 0.5) * this.noise

		const BLOCK = 64
		for (const s of this.sounds) {
			const from = Math.max(0, Math.ceil((s.start - first) * sr))
			if (from >= n) continue
			for (let k = 0; k < s.gains.length; k++) {
				const ratio = (k + 1) * Math.sqrt(1 + s.inharmonicity * (k + 1) ** 2)
				// Envelope, filter gain and frequency change slowly: compute them every 64 samples
				// and rotate a phasor in between instead of calling Math.sin for every sample
				for (let b = from; b < n; b += BLOCK) {
					const t = first + b / sr
					const f = this.frequencyAt(s, t) * ratio
					// Magnitude of a 2nd-order Butterworth low-pass at the filter's cutoff
					const gain = (s.gains[k] * this.envelope(s, t)) / Math.sqrt(1 + (f / this.lowPassHz) ** 4)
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
export function installFakeAudio(instrument: VirtualInstrument) {
	class FakeNode {
		connect() {}
	}
	class FakeBiquadFilter extends FakeNode {
		type = 'lowpass'
		Q = { value: 1 }
		frequency = {
			get value() {
				return instrument.lowPassHz
			},
			set value(hz: number) {
				instrument.lowPassHz = hz
			},
		}
	}
	class FakeAnalyser extends FakeNode {
		fftSize = 2048
		getFloatTimeDomainData(buffer: Float32Array) {
			instrument.fill(buffer)
		}
	}
	class FakeAudioContext {
		sampleRate = instrument.sampleRate
		createBiquadFilter() {
			return new FakeBiquadFilter()
		}
		createAnalyser() {
			return new FakeAnalyser()
		}
		createMediaStreamSource() {
			return new FakeNode()
		}
		close() {
			return Promise.resolve()
		}
	}
	vi.stubGlobal('AudioContext', FakeAudioContext)
	vi.stubGlobal('navigator', {
		mediaDevices: { getUserMedia: async () => ({ getTracks: () => [{ stop() {} }] }) },
	})
	vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) =>
		setTimeout(() => cb(performance.now()), 16),
	)
	vi.stubGlobal('cancelAnimationFrame', (id: ReturnType<typeof setTimeout>) => clearTimeout(id))
}
