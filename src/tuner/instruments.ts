import type { InstrumentCategory } from '../data/tunings'

/** Per-instrument settings of the tuning engine */
export interface InstrumentConfig {
	/** How long (ms) the string must stay in tune to be confirmed */
	stableMs: number
	/** Clarity (0–1, how clearly pitched the sound is) a frame needs to start a reading */
	clarityThreshold: number
	/**
	 * Clarity a frame needs to carry on a reading already going: lower, for the quieter tail
	 * of a note, but never so low that the noise of its last moments moves the needle.
	 * Always ≤ clarityThreshold.
	 */
	sustainClarity: number
}

/*
 * Clarity is the height of the period peak of the NSDF: about S/(S+N) for a tone in noise.
 * Pure room noise never reaches 0.45, a string at 0 dB SNR reads 0.5 with errors of tens of
 * cents; 0.85 is about 8 dB of SNR, 0.75 about 5 dB.
 *
 * stableMs: a plucked steel string sustains for seconds, so a second in tune is quick and
 * still proves the reading steady; nylon ukulele strings die away sooner, and a bowed violin
 * string holds its pitch for as long as it is bowed. Bass strings settle more slowly after
 * the attack.
 */
export const INSTRUMENT_CONFIGS: Record<InstrumentCategory, InstrumentConfig> = {
	bass: { stableMs: 1200, clarityThreshold: 0.85, sustainClarity: 0.75 },
	guitar: { stableMs: 1000, clarityThreshold: 0.85, sustainClarity: 0.75 },
	ukulele: { stableMs: 700, clarityThreshold: 0.85, sustainClarity: 0.75 },
	// Bow noise lowers the clarity of a perfectly steady note
	violin: { stableMs: 600, clarityThreshold: 0.8, sustainClarity: 0.7 },
}

/** The configuration for `category`, guitar's for anything else (custom tunings, say). */
export function instrumentConfig(category: string): InstrumentConfig {
	return INSTRUMENT_CONFIGS[category as InstrumentCategory] ?? INSTRUMENT_CONFIGS.guitar
}
