/**
 * The pitch detector on synthetic strings: plucked-string spectra through the capture's
 * low-pass filter, with noise, inharmonicity, other strings ringing, and a microphone that
 * barely hears the fundamental.
 */
import { describe, expect, it } from 'vitest'
import { PRESET_TUNINGS } from '../data/tunings'
import {
	createPitchDetector,
	lowPassCutoff,
	MAX_RAW_LENGTH,
	planAnalysis,
	READ_RANGE_CENTS,
	type AnalysisPlan,
} from './detector'
import { centsOff } from './pitch'

/** Small deterministic PRNG (mulberry32) */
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
const random = prng(2024)
/** Roughly normal, unit variance */
const gaussian = () => {
	let sum = 0
	for (let i = 0; i < 6; i++) sum += random()
	return (sum - 3) * Math.SQRT2
}

const PLUCKED = [1, 0.5, 0.33, 0.25, 0.2, 0.17]

interface StringSound {
	freq: number
	/** Partial amplitudes, fundamental first */
	partials?: number[]
	/** Inharmonicity B: partial k at k·f·√(1 + B·k²) */
	inharmonicity?: number
	amplitude?: number
}

/** `input` through a 2nd-order Butterworth low-pass at `cutoff`, as a BiquadFilterNode does */
function lowPass(input: Float32Array, cutoff: number, sampleRate: number) {
	const w0 = (2 * Math.PI * cutoff) / sampleRate
	const alpha = Math.sin(w0) / Math.SQRT2
	const cos = Math.cos(w0)
	const [b0, b1, b2] = [(1 - cos) / 2, 1 - cos, (1 - cos) / 2]
	const [a0, a1, a2] = [1 + alpha, -2 * cos, 1 - alpha]
	const out = new Float32Array(input.length)
	let [x1, x2, y1, y2] = [0, 0, 0, 0]
	for (let i = 0; i < input.length; i++) {
		const y = (b0 * input[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0
		;[x2, x1, y2, y1] = [x1, input[i], y1, y]
		out[i] = y
	}
	return out
}

/**
 * `length` samples of strings at `sampleRate`, each partial shaped by the low-pass filter the
 * capture puts in front of the detector for `targetHz`, plus white noise of RMS `noise` (or,
 * with `filteredNoise`, of RMS `noise` after that filter, as a microphone's noise is).
 */
function render(
	sounds: StringSound[],
	targetHz: number,
	{ length = MAX_RAW_LENGTH, sampleRate = 48000, noise = 0, filteredNoise = false } = {},
) {
	const out = new Float32Array(length)
	const cutoff = lowPassCutoff(targetHz)
	for (const s of sounds) {
		const partials = s.partials ?? PLUCKED
		for (let k = 0; k < partials.length; k++) {
			const n = k + 1
			const f = s.freq * n * Math.sqrt(1 + (s.inharmonicity ?? 0) * n * n)
			const gain = ((s.amplitude ?? 0.1) * partials[k]) / Math.sqrt(1 + (f / cutoff) ** 4)
			const phase = random() * 2 * Math.PI
			const w = (2 * Math.PI * f) / sampleRate
			for (let i = 0; i < length; i++) out[i] += gain * Math.sin(w * i + phase)
		}
	}
	if (filteredNoise) {
		const white = Float32Array.from({ length: length + 4096 }, gaussian)
		const shaped = lowPass(white, cutoff, sampleRate).subarray(4096)
		let power = 0
		for (const v of shaped) power += v * v
		const gain = noise / Math.sqrt(power / length)
		for (let i = 0; i < length; i++) out[i] += gain * shaped[i]
	} else {
		for (let i = 0; i < length; i++) out[i] += noise * gaussian()
	}
	return out
}

const detector = createPitchDetector()
const analyze = (samples: Float32Array, plan: AnalysisPlan) => detector.analyze(samples, plan)

/** Every distinct string frequency of every preset tuning */
const STRINGS = [...new Set(PRESET_TUNINGS.flatMap((t) => t.tuning.map((s) => s.frequency)))].sort(
	(a, b) => a - b,
)

describe('planAnalysis', () => {
	it.each([44100, 48000, 96000])('fits every string at %i Hz', (sampleRate) => {
		for (const f of STRINGS) {
			const plan = planAnalysis(f, sampleRate)
			const period = plan.rate / f
			// Enough samples per period for an exact interpolation, and no aliasing of the
			// low-passed input
			expect(period).toBeGreaterThanOrEqual(64)
			expect(plan.rate).toBeGreaterThanOrEqual(8 * lowPassCutoff(f))
			// A fifth below the string is still within the longest lag
			expect(plan.maxLag).toBeGreaterThan(period * 2 ** (READ_RANGE_CENTS / 1200))
			expect(plan.windowLength).toBeLessThanOrEqual(plan.analysedLength)
			expect(plan.frameLength + plan.frameHop).toBeLessThanOrEqual(plan.analysedLength)
			expect(plan.rawLength).toBeLessThanOrEqual(MAX_RAW_LENGTH)
		}
	})

	it('listens to about 60–80 ms on a guitar string, longer on a low bass string', () => {
		const ms = (f: number) => {
			const plan = planAnalysis(f, 48000)
			return (plan.windowLength / plan.rate) * 1000
		}
		expect(ms(82.41)).toBeGreaterThan(60)
		expect(ms(82.41)).toBeLessThan(90)
		expect(ms(329.63)).toBeLessThan(70)
		expect(ms(30.87)).toBeLessThan(200)
	})
})

describe('accuracy', () => {
	it('reads every preset string within 0.05 cent on a clean string, detuned up to ±50 cents', () => {
		for (const target of STRINGS) {
			const plan = planAnalysis(target, 48000)
			for (const detune of [-50, -17.3, 0, 8.6, 50]) {
				const freq = target * 2 ** (detune / 1200)
				const estimate = analyze(render([{ freq }], target, { noise: 0.0005 }), plan)
				expect(estimate, `${target} Hz ${detune}¢`).not.toBeNull()
				expect(
					Math.abs(centsOff(estimate!.frequency, freq)),
					`${target} Hz ${detune}¢`,
				).toBeLessThan(0.05)
				expect(estimate!.clarity).toBeGreaterThan(0.95)
			}
		}
	})

	it('stays within 1.5 cents at 10 dB of signal-to-noise', () => {
		for (const target of [41.2, 82.41, 110, 146.83, 196, 246.94, 329.63, 440, 659.25]) {
			const plan = planAnalysis(target, 48000)
			const errors: number[] = []
			for (let trial = 0; trial < 12; trial++) {
				const freq = target * 2 ** ((random() - 0.5) / 12)
				const estimate = analyze(render([{ freq }], target, { noise: 0.02 }), plan)
				errors.push(Math.abs(centsOff(estimate!.frequency, freq)))
			}
			expect(Math.max(...errors), `${target} Hz`).toBeLessThan(1.5)
		}
	})

	it('reads a stiff (inharmonic) string at its fundamental, within half a cent', () => {
		// B = 1e-4: about a wound low E string; its 2nd partial is 0.35 cents sharp
		for (const target of [82.41, 110, 146.83]) {
			const estimate = analyze(
				render([{ freq: target, inharmonicity: 1e-4 }], target),
				planAnalysis(target, 48000),
			)
			expect(Math.abs(centsOff(estimate!.frequency, target))).toBeLessThan(0.5)
		}
	})

	it('reads the same at 44.1 kHz', () => {
		const target = 82.41
		const estimate = analyze(
			render([{ freq: target }], target, { sampleRate: 44100, noise: 0.002 }),
			planAnalysis(target, 44100),
		)
		expect(Math.abs(centsOff(estimate!.frequency, target))).toBeLessThan(0.1)
	})
})

describe('a microphone that barely hears the fundamental', () => {
	it('still finds the string (or exactly its octave), with a good share of energy there', () => {
		// A phone microphone on a bass: the fundamental 25 dB down, the 2nd harmonic 12 dB down
		const phone = [0.056, 0.125, 0.167, 0.18, 0.17, 0.12, 0.1, 0.08]
		for (const target of [30.87, 41.2, 55, 82.41]) {
			const estimate = analyze(
				render([{ freq: target, partials: phone }], target, { noise: 0.001 }),
				planAnalysis(target, 48000),
			)
			const cents = centsOff(estimate!.frequency, target)
			const fromString = Math.min(Math.abs(cents), Math.abs(cents - 1200))
			expect(fromString, `${target} Hz`).toBeLessThan(0.2)
			expect(estimate!.fundamentalShare, `${target} Hz`).toBeGreaterThan(0.1)
		}
	})
})

describe('other strings ringing', () => {
	// Each string of a standard guitar with the one below it (a fourth or a major third) still
	// ringing 6 dB down. A period method alone reads 15–22 cents flat here.
	const pairs: [below: number, string: number][] = [
		[82.41, 110],
		[110, 146.83],
		[146.83, 196],
		[196, 246.94],
		[246.94, 329.63],
	]
	it.each(pairs)(
		'reads the string over the one below it (%f Hz ringing, %f Hz plucked)',
		(below, string) => {
			const estimate = analyze(
				render(
					[
						{ freq: string, amplitude: 0.1 },
						{ freq: below, amplitude: 0.05 },
					],
					string,
				),
				planAnalysis(string, 48000),
			)
			expect(Math.abs(centsOff(estimate!.frequency, string))).toBeLessThan(1)
		},
	)

	it.each(pairs)(
		'with the one below almost as loud (%f Hz), the sound is unclear but the harmonics of %f Hz agree',
		(below, string) => {
			const estimate = analyze(
				render(
					[
						{ freq: string, amplitude: 0.1 },
						{ freq: below, amplitude: 0.07 },
					],
					string,
				),
				planAnalysis(string, 48000),
			)
			expect(estimate!.clarity).toBeLessThan(0.75)
			expect(estimate!.refined).toBe(true)
			expect(estimate!.harmonicSpread).toBeLessThan(1.5)
			expect(Math.abs(centsOff(estimate!.frequency, string))).toBeLessThan(1)
		},
	)

	it('noise sets the harmonics apart', () => {
		// In-band noise moves the phase of each harmonic its own way: here the microphone's noise,
		// through the low-pass filter, half as strong as the string (6 dB of SNR)
		const spreads: number[] = []
		for (let trial = 0; trial < 12; trial++) {
			const estimate = analyze(
				render([{ freq: 196 }], 196, { noise: 0.045, filteredNoise: true }),
				planAnalysis(196, 48000),
			)
			if (estimate?.refined) spreads.push(estimate.harmonicSpread)
		}
		spreads.sort((a, b) => a - b)
		expect(spreads[spreads.length >> 1]).toBeGreaterThan(1.5)
	})

	it('gives no share to a phantom fundamental made up by two other strings', () => {
		// B3 and E4 repeat together every period of E2 (they are its 3rd and 4th harmonics)
		const E2 = 82.41
		const estimate = analyze(
			render(
				[
					{ freq: 246.94, partials: [1, 0.5, 0.33] },
					{ freq: 329.63, partials: [1, 0.5, 0.33] },
				],
				E2,
			),
			planAnalysis(E2, 48000),
		)
		// The period method finds an E2, as clear as a real one…
		expect(Math.abs(centsOff(estimate!.frequency, E2))).toBeLessThan(10)
		expect(estimate!.clarity).toBeGreaterThan(0.95)
		// …but there is nothing at E2 or its octave
		expect(estimate!.fundamentalShare).toBeLessThan(0.01)
	})
})

describe('no pitch', () => {
	it('finds nothing in silence', () => {
		expect(analyze(new Float32Array(MAX_RAW_LENGTH), planAnalysis(110, 48000))).toBeNull()
	})

	it('is unclear on noise alone', () => {
		for (const target of [41.2, 110, 329.63]) {
			const estimate = analyze(render([], target, { noise: 0.01 }), planAnalysis(target, 48000))
			expect(estimate?.clarity ?? 0).toBeLessThan(0.6)
		}
	})

	it('needs the samples the plan asks for', () => {
		const plan = planAnalysis(82.41, 48000)
		expect(analyze(new Float32Array(plan.rawLength - 1).fill(0.1), plan)).toBeNull()
	})
})
