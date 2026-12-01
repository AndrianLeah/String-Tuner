/**
 * The pitch detector: the McLeod Pitch Method (normalised square difference function, NSDF),
 * aimed at one string at a time. Pure: no Vue, no Web Audio.
 *
 * Because the tuner always knows which string it is listening for, every analysis is planned
 * around that string (`planAnalysis`):
 *  - Decimation. The input is already low-passed at a few times the string (`lowPassCutoff`), so
 *    it is averaged down to a rate that still gives ≥ 64 samples per period. Low strings cost
 *    as little as high ones, and the window can be long enough for a 31 Hz bass B.
 *  - Window. A reference span of max(60 ms, 4 periods) is correlated with itself at every lag
 *    up to the period of the lowest note read for the string (a fifth below it). Every lag uses
 *    the same number of samples, so the NSDF has none of the spurious peaks a shrinking overlap
 *    gives at long lags, and the newest samples come first so the reading is current.
 *  - Coarse pitch. The NSDF is computed in double precision through one FFT pair, and the chosen
 *    peak is refined by parabolic interpolation: a small fraction of a cent on a clean string.
 *  - Fine pitch. A period method reads a blend of everything that rings: with the previous
 *    string still sounding 12 dB down, it reads the new one 5–10 cents flat. So the coarse
 *    pitch is then measured again the way a strobe tuner does, narrow-band: the phase advance
 *    of the fundamental and of the 2nd harmonic between two Hann-windowed frames of 12 periods
 *    each. Other strings (a third or a fourth away) fall outside those narrow bands, and the
 *    reading stays within about a cent of the string's own pitch.
 */
import { FFT } from './fft'

export interface PitchEstimate {
	/** Fundamental frequency, Hz */
	frequency: number
	/** 0–1: the NSDF at that period, how periodic (how clearly pitched) the sound is */
	clarity: number
	/**
	 * 0–1: the share of the sound's energy at that frequency and its octave. A real string
	 * has a good part of its energy there, even through a phone microphone that hardly hears a
	 * bass fundamental (15% or more). Other strings ringing together can add up to a period with
	 * nothing at it: B3 and E4 together repeat at the period of E2, with no E2 in them.
	 */
	fundamentalShare: number
	/**
	 * True when `frequency` is the fine (phase) measurement. False when only the coarse one was
	 * possible: in the first moments of a note, or when the two disagree. The tuner shows only
	 * fine pitches: with another string ringing, a coarse one can be several cents off.
	 */
	refined: boolean
	/**
	 * Cents between the pitch measured on the fundamental and the one measured on the 2nd
	 * harmonic. A string read cleanly gives the same pitch on both (within a cent, or two on a
	 * stiff string); noise in the bands pulls each its own way. Unlike clarity, other strings
	 * ringing, outside these narrow bands, leave it small.
	 */
	harmonicSpread: number
}

export interface AnalysisPlan {
	/** Rate of the input, Hz */
	sampleRate: number
	/** Input samples averaged into one analysed sample */
	decimation: number
	/** Rate of the analysed samples, Hz */
	rate: number
	/** Samples correlated at every lag */
	spanLength: number
	/** Longest lag (period) searched, in analysed samples */
	maxLag: number
	/** Samples the coarse (NSDF) analysis uses: the span plus the longest lag, plus one */
	windowLength: number
	/** Samples in each of the two frames of the fine (phase) measurement */
	frameLength: number
	/** How far apart the two frames are, in samples: the newer one ends with the newest sample */
	frameHop: number
	/** Analysed samples in all: the longer of the two analyses */
	analysedLength: number
	/** Input samples one analysis needs, the newest ones: analysedLength × decimation */
	rawLength: number
}

/** How far below the string a pitch is still read as that string, flat (a fifth) */
export const READ_RANGE_CENTS = 700
/** Fewest analysed samples per period of the string, for an exact interpolation */
const MIN_SAMPLES_PER_PERIOD = 64
/** The analysed rate stays this far above the low-pass cutoff, so nothing folds back */
const MIN_RATE_OVER_CUTOFF = 8
const MAX_DECIMATION = 32
/** The reference span lasts at least this long… */
const SPAN_SECONDS = 0.06
/** …and holds at least this many periods of the string */
const SPAN_PERIODS = 4
/**
 * McLeod's k: the period is the first NSDF key maximum at least this high relative to the
 * highest one. Lower picks harmonics more often, higher picks sub-octaves more often.
 */
const KEY_MAXIMUM_RATIO = 0.9
/**
 * Periods of the string in each frame of the fine measurement. A neighbouring string a fourth
 * away is then 3 bins off, where the Hann window lets through −37 dB of it; a major third
 * (2.5 bins) about −32 dB.
 */
const FRAME_PERIODS = 12
/** …but a frame never lasts longer than this (the low strings of a bass) */
const MAX_FRAME_SECONDS = 0.3
/** The fine pitch replaces the coarse one only within this distance of it */
const MAX_REFINEMENT_CENTS = 50
/**
 * The older frame must hold at least this share of the newer one's amplitude. Just after a
 * pluck it is still partly silence: cut short, it lets in more of any other string ringing,
 * and the first readings lean a few cents toward it.
 */
const MIN_FRAME_BALANCE = 0.8
/** The analyser buffer can hold no more than this */
export const MAX_RAW_LENGTH = 32768

/**
 * Low-pass cutoff for a string: three times its frequency, so the fundamental and the first
 * harmonics pass and the upper ones, which mislead period detection, are damped. Never below
 * 280 Hz, so a bass string the microphone hardly hears still has harmonics to be read from.
 */
export function lowPassCutoff(targetHz: number): number {
	return Math.min(2000, Math.max(280, 3 * targetHz))
}

/** The analysis for a string at `targetHz`, heard at `sampleRate` */
export function planAnalysis(targetHz: number, sampleRate: number): AnalysisPlan {
	const cutoff = lowPassCutoff(targetHz)
	let decimation = 1
	while (decimation < MAX_DECIMATION) {
		const rate = sampleRate / (decimation * 2)
		if (rate < MIN_SAMPLES_PER_PERIOD * targetHz || rate < MIN_RATE_OVER_CUTOFF * cutoff) break
		decimation *= 2
	}
	const rate = sampleRate / decimation
	const period = rate / targetHz
	const maxLag = Math.ceil(period * 2 ** (READ_RANGE_CENTS / 1200)) + 2
	const spanLength = Math.ceil(Math.max(SPAN_SECONDS * rate, SPAN_PERIODS * period))
	const windowLength = spanLength + maxLag + 1
	// Two frames half overlapping; shortened if the analyser could not hold them
	const maxAnalysed = Math.floor(MAX_RAW_LENGTH / decimation)
	const frameLength = Math.max(
		16,
		Math.min(
			Math.round(FRAME_PERIODS * period),
			Math.round(MAX_FRAME_SECONDS * rate),
			Math.floor((maxAnalysed * 2) / 3),
		),
	)
	const frameHop = Math.round(frameLength / 2)
	const analysedLength = Math.min(maxAnalysed, Math.max(windowLength, frameLength + frameHop))
	return {
		sampleRate,
		decimation,
		rate,
		spanLength,
		maxLag,
		windowLength,
		frameLength,
		frameHop,
		analysedLength,
		rawLength: analysedLength * decimation,
	}
}

function nextPowerOfTwo(n: number): number {
	let p = 1
	while (p < n) p <<= 1
	return p
}

export interface PitchDetector {
	/**
	 * The pitch of the newest `plan.rawLength` samples of `input`, or null when there is no
	 * period to find (silence, or only noise).
	 */
	analyze(input: Float32Array, plan: AnalysisPlan): PitchEstimate | null
}

export function createPitchDetector(): PitchDetector {
	let fft: FFT | null = null
	// Analysed samples (newest first), FFT buffers, running energy, NSDF, Hann window
	let x = new Float64Array(0)
	let re = new Float64Array(0)
	let im = new Float64Array(0)
	let pr = new Float64Array(0)
	let pi = new Float64Array(0)
	let energy = new Float64Array(0)
	let nsdf = new Float64Array(0)
	let hann = new Float64Array(0)
	const peaks: number[] = []

	function allocate(plan: AnalysisPlan) {
		const size = nextPowerOfTwo(plan.windowLength)
		if (!fft || fft.size !== size) {
			fft = new FFT(size)
			re = new Float64Array(size)
			im = new Float64Array(size)
			pr = new Float64Array(size)
			pi = new Float64Array(size)
		}
		if (x.length !== plan.analysedLength) x = new Float64Array(plan.analysedLength)
		if (nsdf.length !== plan.windowLength) {
			energy = new Float64Array(plan.windowLength + 1)
			nsdf = new Float64Array(plan.windowLength)
		}
		if (hann.length !== plan.frameLength) {
			const m = plan.frameLength
			hann = new Float64Array(m)
			for (let n = 0; n < m; n++) hann[n] = 0.5 - 0.5 * Math.cos((2 * Math.PI * (n + 0.5)) / m)
		}
	}

	/** Coarse pitch: the McLeod key maximum of the NSDF, interpolated */
	function coarsePitch(plan: AnalysisPlan): { frequency: number; clarity: number } | null {
		const transform = fft as FFT
		const size = transform.size
		const { spanLength, maxLag, windowLength: length } = plan

		energy[0] = 0
		for (let i = 0; i < length; i++) energy[i + 1] = energy[i] + x[i] * x[i]
		const spanEnergy = energy[spanLength]
		if (!(spanEnergy > 0)) return null

		// Correlate the span with the whole window: one FFT of span + i·window splits into the
		// two spectra, their cross-spectrum conj(S)·W goes back through one inverse FFT. Every
		// index stays below the FFT size, so the circular correlation is the linear one.
		for (let i = 0; i < size; i++) {
			re[i] = i < spanLength ? x[i] : 0
			im[i] = i < length ? x[i] : 0
		}
		transform.transform(re, im)
		for (let k = 0; k < size; k++) {
			const mirror = (size - k) & (size - 1)
			const zr = re[k]
			const zi = im[k]
			const wr = re[mirror]
			const wi = im[mirror]
			const sr = (zr + wr) / 2
			const si = (zi - wi) / 2
			const xr = (zi + wi) / 2
			const xi = (wr - zr) / 2
			pr[k] = sr * xr + si * xi
			pi[k] = sr * xi - si * xr
		}
		transform.transform(pr, pi, true)

		// NSDF: n(τ) = 2·Σ s[j]·x[j+τ] / Σ (s[j]² + x[j+τ]²), the same span at every lag
		for (let lag = 0; lag <= maxLag + 1; lag++) {
			const m = spanEnergy + energy[lag + spanLength] - energy[lag]
			nsdf[lag] = m > 0 ? (2 * pr[lag]) / size / m : 0
		}

		// Key maxima: the highest point of each positive lobe after the one around lag 0
		let lag = 1
		while (lag <= maxLag && nsdf[lag] > 0) lag++
		peaks.length = 0
		let best = -Infinity
		let bestLag = -1
		let highest = -Infinity
		for (; lag <= maxLag; lag++) {
			const v = nsdf[lag]
			if (v > 0) {
				if (v > best) {
					best = v
					bestLag = lag
				}
			} else if (bestLag >= 0) {
				peaks.push(bestLag)
				if (best > highest) highest = best
				best = -Infinity
				bestLag = -1
			}
		}
		// A lobe still open at the longest lag counts only if it peaked inside the range
		if (bestLag >= 0 && bestLag < maxLag) {
			peaks.push(bestLag)
			if (best > highest) highest = best
		}
		if (peaks.length === 0) return null

		const chosen = peaks.find((p) => nsdf[p] >= KEY_MAXIMUM_RATIO * highest) as number

		// Parabolic interpolation through the peak and its neighbours
		const y0 = nsdf[chosen - 1]
		const y1 = nsdf[chosen]
		const y2 = nsdf[chosen + 1]
		const curvature = y0 - 2 * y1 + y2
		const shift = curvature < 0 ? (0.5 * (y0 - y2)) / curvature : 0
		const clarity = Math.min(1, Math.max(0, y1 - 0.25 * (y0 - y2) * shift))
		return { frequency: plan.rate / (chosen + shift), clarity }
	}

	let demodRe = 0
	let demodIm = 0
	/** Σ hann[n]·x[offset+n]·e^(iωn): with x newest first, the phase of the frame at `offset` */
	function demodulate(offset: number, omega: number) {
		const c = Math.cos(omega)
		const s = Math.sin(omega)
		let pRe = 1
		let pIm = 0
		let sumRe = 0
		let sumIm = 0
		for (let n = 0; n < hann.length; n++) {
			const v = hann[n] * x[offset + n]
			sumRe += v * pRe
			sumIm += v * pIm
			const t = pRe * c - pIm * s
			pIm = pRe * s + pIm * c
			pRe = t
		}
		demodRe = sumRe
		demodIm = sumIm
	}

	interface Harmonics {
		/** Fine pitch near the coarse one, or null (see measureHarmonics) */
		fine: number | null
		/** Share of the newer frame's energy at the pitch and its octave */
		share: number
		/** Cents between the pitch the fundamental gives and the one the 2nd harmonic gives */
		spread: number
	}

	/**
	 * The fundamental and the 2nd harmonic of `coarse` in the two frames. Fine pitch: the phase
	 * advance from the older frame to the newer one, averaged by strength; null when the older
	 * frame is still too quiet (an attack) or nothing rings near `coarse`.
	 */
	function measureHarmonics(coarse: number, plan: AnalysisPlan): Harmonics {
		const hop = plan.frameHop
		const frame = hann.length
		let frameEnergy = 0
		for (let n = 0; n < frame; n++) frameEnergy += (hann[n] * x[n]) ** 2
		let sum = 0
		let weights = 0
		let power = 0
		let fineValid = true
		let fromFundamental = 0
		let fromOctave = 0
		for (let harmonic = 1; harmonic <= 2; harmonic++) {
			const omega = (2 * Math.PI * coarse * harmonic) / plan.rate
			if (omega > 0.8 * Math.PI) break
			demodulate(0, omega)
			const newRe = demodRe
			const newIm = demodIm
			demodulate(hop, omega)
			const oldRe = demodRe
			const oldIm = demodIm
			const newMag = Math.hypot(newRe, newIm)
			const oldMag = Math.hypot(oldRe, oldIm)
			// A sinusoid of amplitude A gives |X|² = A²M²/16 and Σ(w·x)² = 3A²M/16: share = A² / Σ A²
			power += newMag * newMag
			if (harmonic === 1 && oldMag < MIN_FRAME_BALANCE * newMag) fineValid = false
			// arg(new · conj(old)) is ω·hop, give or take whole turns: take the turn nearest the
			// coarse pitch
			const advance = Math.atan2(newIm * oldRe - newRe * oldIm, newRe * oldRe + newIm * oldIm)
			const turns = Math.round((omega * hop - advance) / (2 * Math.PI))
			const measured = (advance + 2 * Math.PI * turns) / hop
			const weight = newMag * oldMag
			const pitch = (measured * plan.rate) / (2 * Math.PI * harmonic)
			if (harmonic === 1) fromFundamental = pitch
			else fromOctave = pitch
			sum += pitch * weight
			weights += weight
		}
		const share = frameEnergy > 0 ? Math.min(1, (3 * power) / (frame * frameEnergy)) : 0
		const spread =
			fromFundamental > 0 && fromOctave > 0
				? Math.abs(1200 * Math.log2(fromOctave / fromFundamental))
				: Infinity
		if (!fineValid || !(weights > 0)) return { fine: null, share, spread }
		const fine = sum / weights
		const close = Math.abs(1200 * Math.log2(fine / coarse)) <= MAX_REFINEMENT_CENTS
		return { fine: close ? fine : null, share, spread }
	}

	function analyze(input: Float32Array, plan: AnalysisPlan): PitchEstimate | null {
		if (input.length < plan.rawLength) return null
		allocate(plan)

		// Average every `decimation` input samples into one, newest first, and remove the mean
		const { decimation, analysedLength } = plan
		const end = input.length
		let mean = 0
		for (let i = 0; i < analysedLength; i++) {
			const stop = end - i * decimation
			let sum = 0
			for (let j = stop - decimation; j < stop; j++) sum += input[j]
			x[i] = sum / decimation
			mean += x[i]
		}
		mean /= analysedLength
		for (let i = 0; i < analysedLength; i++) x[i] -= mean

		const coarse = coarsePitch(plan)
		if (!coarse) return null
		const { fine, share, spread } = measureHarmonics(coarse.frequency, plan)
		return {
			frequency: fine ?? coarse.frequency,
			clarity: coarse.clarity,
			fundamentalShare: share,
			refined: fine !== null,
			harmonicSpread: spread,
		}
	}

	return { analyze }
}
