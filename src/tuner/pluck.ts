/**
 * The pluck finder: tells which note has just started, whatever else is still ringing. Pure:
 * no Vue, no Web Audio.
 *
 * The detector (detector.ts) measures one string to a fraction of a cent, but has to be told
 * which. This finds out, to within a fraction of a semitone, by listening only to what is new:
 *  - The spectrum of the last moments, minus the loudest each frequency has been before them, is
 *    the *fresh* energy. A string that rings on, fading or beating against another, is louder in
 *    its past than now and leaves nothing.
 *  - The period of that fresh sound is its pitch. A pitch must have energy of its own, at itself
 *    or its octave and among its odd harmonics, or it is a multiple of the real period.
 *  - It is a new note when the fresh part is clearly pitched and is a good part of the whole
 *    sound, or most of what sounds at that note's own harmonics (a soft note under a loud one).
 */
import { FFT } from './fft'
import { FILTER_WARM_UP, lowPass } from './filter'
import { centsOff } from './pitch'

/** The pitches to listen for: from the lowest string, well flat, to the highest, well sharp */
export interface PitchRange {
	lowHz: number
	highHz: number
}

export interface Pluck {
	/** Pitch (Hz) of a note that has just started, told once; null otherwise */
	onset: number | null
	/** A new sound is there but not yet understood: nothing should be read */
	starting: boolean
	/** Nothing else was sounding: what is heard is only this note, from its first moment */
	alone: boolean
}

export interface PluckFinder {
	/** Listen to the newest of `samples` at `now` (ms); call once a tick */
	hear(samples: Float32Array, now: number): Pluck
	/** Forget everything heard: what rings from here on is new */
	reset(): void
}

/** The low-pass filter lets a few harmonics of the highest note through */
const CUTOFF_OVER_HIGHEST = 2.5
/** The analysed rate: this many samples per period of the highest note, or this many per second */
const MIN_SAMPLES_PER_PERIOD = 16
const MIN_RATE = 6000
/** The window lasts this long, or this many periods of the lowest note */
const WINDOW_SECONDS = 0.05
const WINDOW_PERIODS = 3
/** How loud a frequency has been fades from memory by 1/e in this time (ms) */
const MEMORY_MS = 1000
/** Spectrum looked at: from this far below the lowest note */
const LOWEST_BIN_RATIO = 0.7
/** Least share of the fresh energy at a pitch or its octave, for it to be a pitch of its own */
const MIN_OWN_SHARE = 0.05
/** …and at the pitch, its 3rd or 5th harmonic: a sub-octave has energy at even ones only */
const MIN_ODD_SHARE = 0.06
/** The shortest period that repeats this well, next to the best one, is the pitch */
const PEAK_RATIO = 0.85
/** How well (0–1) the fresh sound must repeat at its period to be a note */
const MIN_CLARITY = 0.6
/** A new note is this much of all the sound… */
const LOUD_SHARE = 0.25
/** …or this much, and this much of what sounds at its own first harmonics */
const SOFT_SHARE = 0.06
const SOFT_OWN_SHARE = 0.5
const OWN_HARMONICS = 4
/** A note this much of all the sound is alone: whatever rings under it is 20 dB down or more */
const ALONE_SHARE = 0.99
/** Two ticks agree on the pitch within this (cents) */
const AGREE_CENTS = 60
/** While one sound goes on, a pitch this far (cents) from the one told corrects it */
const CORRECTION_CENTS = 250

const NOTHING: Pluck = { onset: null, starting: false, alone: false }

function nextPowerOfTwo(n: number): number {
	let p = 2
	while (p < n) p <<= 1
	return p
}

export function createPluckFinder({ lowHz, highHz }: PitchRange, sampleRate: number): PluckFinder {
	let decimation = 1
	const enough = Math.max(MIN_SAMPLES_PER_PERIOD * highHz, MIN_RATE)
	while (sampleRate / (decimation * 2) >= enough) decimation *= 2
	const rate = sampleRate / decimation
	const length = Math.round(Math.max(WINDOW_SECONDS, WINDOW_PERIODS / lowHz) * rate)
	const windowMs = (length / rate) * 1000

	const fft = new FFT(nextPowerOfTwo(2 * length))
	const size = fft.size
	const half = size / 2
	const re = new Float64Array(size)
	const im = new Float64Array(size)
	const lowestBin = Math.ceil((LOWEST_BIN_RATIO * lowHz * size) / rate)
	/** A tone fills this many bins either side of its own (the Hann window's main lobe, nearly) */
	const spread = (1.5 * size) / length
	const shortest = Math.floor(rate / highHz)
	const longest = Math.ceil(rate / lowHz)

	const hann = Float64Array.from(
		{ length },
		(_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / length),
	)
	/** The window's own autocorrelation, which every sound's is multiplied by */
	const taper = new Float64Array(longest + 2)
	re.set(hann)
	fft.transform(re, im)
	for (let k = 0; k < size; k++) {
		re[k] = re[k] ** 2 + im[k] ** 2
		im[k] = 0
	}
	fft.transform(re, im, true)
	for (let lag = 0; lag < taper.length; lag++) taper[lag] = re[lag] / re[0]

	let filtered = new Float32Array(0)
	const fresh = new Float64Array(half + 1)
	/** The loudest each frequency has been, fading; from spectra at least one window old */
	const held = new Float64Array(half + 1)
	/** Spectra too recent to be held: they overlap the note that is starting */
	const recent: { at: number; power: Float64Array }[] = []
	const spare: Float64Array[] = []
	let lastHeard: number | null = null
	/** The pitch at the last tick, and the one told for the sound going on; 0 for none */
	let previous = 0
	let told = 0

	/** The newest samples, low-passed, averaged down and windowed, into `re` */
	function load(samples: Float32Array) {
		if (filtered.length !== samples.length) filtered = new Float32Array(samples.length)
		const start = samples.length - length * decimation
		const from = Math.max(0, start - FILTER_WARM_UP)
		lowPass(samples, from, CUTOFF_OVER_HIGHEST * highHz, sampleRate, filtered)
		re.fill(0)
		im.fill(0)
		let mean = 0
		for (let i = 0; i < length; i++) {
			let sum = 0
			const at = start + i * decimation
			for (let j = at; j < at + decimation; j++) sum += filtered[j]
			re[i] = sum / decimation
			mean += re[i]
		}
		mean /= length
		for (let i = 0; i < length; i++) re[i] = (re[i] - mean) * hann[i]
	}

	/** Move the spectra that no longer overlap the newest window into `held` */
	function remember(now: number) {
		const fade = lastHeard === null ? 1 : Math.exp(-(now - lastHeard) / MEMORY_MS)
		lastHeard = now
		for (let k = 0; k <= half; k++) held[k] *= fade
		while (recent.length && now - recent[0].at >= windowMs) {
			const { power } = recent.shift() as { power: Float64Array }
			for (let k = 0; k <= half; k++) if (power[k] > held[k]) held[k] = power[k]
			spare.push(power)
		}
	}

	function energyNear(spectrum: Float64Array, hz: number): number {
		const bin = (hz * size) / rate
		const last = Math.min(half, Math.floor(bin + spread))
		let sum = 0
		for (let k = Math.max(0, Math.ceil(bin - spread)); k <= last; k++) sum += spectrum[k]
		return sum
	}

	/** How well (0–1) the fresh sound repeats after `lag` samples; its spectrum is in `re` */
	const repeats = (lag: number) => re[lag] / re[0] / taper[lag]

	/** The pitch of the fresh sound within the range, and how clear it is; null for none */
	function freshPitch(freshTotal: number): { hz: number; clarity: number } | null {
		re.fill(0)
		im.fill(0)
		for (let k = lowestBin; k < half; k++) {
			re[k] = fresh[k]
			re[size - k] = fresh[k]
		}
		fft.transform(re, im, true)
		if (!(re[0] > 0)) return null

		// The highest point of each stretch above zero, after the one around lag 0
		const peaks: number[] = []
		let lag = 1
		while (lag < longest && repeats(lag) > 0) lag++
		let top = -1
		for (; lag <= longest; lag++) {
			if (repeats(lag) <= 0) {
				if (top > 0) peaks.push(top)
				top = -1
			} else if (top < 0 || repeats(lag) > repeats(top)) top = lag
		}
		if (top > 0 && top < longest) peaks.push(top)

		const candidates = peaks.filter((peak) => {
			if (peak < shortest) return false
			const hz = rate / peak
			const own = energyNear(fresh, hz)
			const odd = own + energyNear(fresh, 3 * hz) + energyNear(fresh, 5 * hz)
			const even = energyNear(fresh, 2 * hz)
			return own + even > MIN_OWN_SHARE * freshTotal && odd > MIN_ODD_SHARE * freshTotal
		})
		const best = Math.max(...candidates.map(repeats))
		const period = candidates.find((peak) => repeats(peak) >= PEAK_RATIO * best)
		if (period === undefined) return null

		const before = repeats(period - 1)
		const at = repeats(period)
		const after = repeats(period + 1)
		const curve = before - 2 * at + after
		const shift = curve < 0 ? (0.5 * (before - after)) / curve : 0
		const hz = rate / (period + shift)
		return hz >= lowHz && hz <= highHz ? { hz, clarity: at } : null
	}

	/** Is most of what sounds at this note's own harmonics fresh? */
	function isItsOwn(hz: number, power: Float64Array): boolean {
		let mine = 0
		let all = 0
		for (let harmonic = 1; harmonic <= OWN_HARMONICS; harmonic++) {
			mine += energyNear(fresh, harmonic * hz)
			all += energyNear(power, harmonic * hz)
		}
		return mine >= SOFT_OWN_SHARE * all
	}

	function hear(samples: Float32Array, now: number): Pluck {
		load(samples)
		fft.transform(re, im)
		remember(now)
		const power = spare.pop() ?? new Float64Array(half + 1)
		let total = 0
		let freshTotal = 0
		for (let k = 0; k <= half; k++) {
			power[k] = re[k] ** 2 + im[k] ** 2
			fresh[k] = k < lowestBin ? 0 : Math.max(0, power[k] - held[k])
			if (k >= lowestBin) total += power[k]
			freshTotal += fresh[k]
		}
		recent.push({ at: now, power })

		const share = total > 0 ? freshTotal / total : 0
		const pitch = share >= SOFT_SHARE ? freshPitch(freshTotal) : null
		const isNew =
			pitch !== null &&
			pitch.clarity >= MIN_CLARITY &&
			(share >= LOUD_SHARE || isItsOwn(pitch.hz, power))
		if (!isNew) {
			previous = 0
			told = 0
			return NOTHING
		}
		const agrees = previous > 0 && Math.abs(centsOff(pitch.hz, previous)) < AGREE_CENTS
		previous = pitch.hz
		const isNews = told === 0 || Math.abs(centsOff(pitch.hz, told)) >= CORRECTION_CENTS
		if (agrees && isNews) {
			told = pitch.hz
			return { onset: told, starting: true, alone: share >= ALONE_SHARE }
		}
		return { onset: null, starting: told === 0, alone: false }
	}

	function reset() {
		held.fill(0)
		while (recent.length) spare.push((recent.pop() as { power: Float64Array }).power)
		lastHeard = null
		previous = 0
		told = 0
	}

	return { hear, reset }
}
