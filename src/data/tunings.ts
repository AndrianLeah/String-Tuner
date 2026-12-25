export const NOTE_ORDER = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const

const SHARP_TO_FLAT: Record<string, string> = {
	'C#': 'Db',
	'D#': 'Eb',
	'F#': 'Gb',
	'G#': 'Ab',
	'A#': 'Bb',
}

/** The pitch of A4 (Hz) that the frequencies of the tunings are written for */
export const CONCERT_PITCH = 440

export function noteToFrequency(note: string, octave: number): number {
	const semitones = NOTE_ORDER.indexOf(note as (typeof NOTE_ORDER)[number])
	const midi = (octave + 1) * 12 + semitones
	return CONCERT_PITCH * Math.pow(2, (midi - 69) / 12)
}

export interface TuningString {
	note: string
	octave: number
	/** Where the string has to be, its `cents` included */
	frequency: number
	/** How far from the note it is meant to be, −50 to 50: only in tunings made by the player */
	cents?: number
}

export const INSTRUMENT_CATEGORIES = ['guitar', 'ukulele', 'bass', 'violin'] as const
export type InstrumentCategory = (typeof INSTRUMENT_CATEGORIES)[number]

export interface TuningPreset {
	id: string
	name: string
	strings: number
	category: InstrumentCategory
	/** Use flat names (Eb, Ab…) when displaying notes */
	preferFlats?: boolean
	/** Any note rather than the strings of an instrument: `tuning` holds every semitone */
	chromatic?: true
	/** From index 0 (thickest/lowest) to last (thinnest/highest) */
	tuning: TuningString[]
}

function s(note: string, octave: number): TuningString {
	return { note, octave, frequency: noteToFrequency(note, octave) }
}

const CHROMATIC_LOWEST = 23 // MIDI number of B0, the low string of a 5-string bass
const CHROMATIC_HIGHEST = 88 // E6

/** Any note, for an instrument or a tuning the app does not have */
export const CHROMATIC: TuningPreset = {
	id: 'chromatic',
	name: 'Chromatic',
	strings: CHROMATIC_HIGHEST - CHROMATIC_LOWEST + 1,
	category: 'guitar',
	chromatic: true,
	tuning: Array.from({ length: CHROMATIC_HIGHEST - CHROMATIC_LOWEST + 1 }, (_, i) => {
		const midi = CHROMATIC_LOWEST + i
		return s(NOTE_ORDER[midi % 12], Math.floor(midi / 12) - 1)
	}),
}

/**
 * The tuning with A4 at `referencePitch` Hz instead of 440, as on a tuner calibrated to that A:
 * every string keeps its note and its frequency moves by the same ratio. At 440 Hz it is the
 * tuning itself.
 */
export function calibrateTuning(tuning: TuningPreset, referencePitch: number): TuningPreset {
	if (referencePitch === CONCERT_PITCH) return tuning
	const ratio = referencePitch / CONCERT_PITCH
	return {
		...tuning,
		tuning: tuning.tuning.map((s) => ({ ...s, frequency: s.frequency * ratio })),
	}
}

/**
 * The tuning with a capo on fret `frets`: what the strings then sound, so what the tuner has to
 * hear. Any note is any note: the chromatic tuning does not change.
 */
export function applyCapo(tuning: TuningPreset, frets: number): TuningPreset {
	if (frets === 0 || tuning.chromatic) return tuning
	return {
		...tuning,
		tuning: tuning.tuning.map((string) => {
			const semitones =
				NOTE_ORDER.indexOf(string.note as (typeof NOTE_ORDER)[number]) + 12 * string.octave + frets
			return {
				...string,
				note: NOTE_ORDER[semitones % 12],
				octave: Math.floor(semitones / 12),
				frequency: string.frequency * 2 ** (frets / 12),
			}
		}),
	}
}

export type NoteNames = 'letters' | 'solfege'

export const SOLFEGE: Record<string, string> = {
	C: 'Do',
	D: 'Re',
	E: 'Mi',
	F: 'Fa',
	G: 'Sol',
	A: 'La',
	B: 'Si',
}

/** A note as the player calls it, its sign apart: the font does not have ♯ and ♭ */
export function noteName(
	note: string,
	{ flats = false, names }: { flats?: boolean; names: NoteNames },
): { name: string; sign: '♯' | '♭' | null } {
	const [letter, mark] = formatNote(note, flats)
	return {
		name: names === 'solfege' ? SOLFEGE[letter] : letter,
		sign: mark === '#' ? '♯' : mark === 'b' ? '♭' : null,
	}
}

export function formatNote(note: string, preferFlats = false): string {
	return preferFlats ? (SHARP_TO_FLAT[note] ?? note) : note
}

export const PRESET_TUNINGS: readonly TuningPreset[] = [
	// ── Guitar ────────────────────────────────────────────────────────────────
	{
		id: 'std6',
		name: 'Standard',
		strings: 6,
		category: 'guitar',
		tuning: [s('E', 2), s('A', 2), s('D', 3), s('G', 3), s('B', 3), s('E', 4)],
	},
	{
		id: 'dropd',
		name: 'Drop D',
		strings: 6,
		category: 'guitar',
		tuning: [s('D', 2), s('A', 2), s('D', 3), s('G', 3), s('B', 3), s('E', 4)],
	},
	{
		id: 'hstep6',
		name: 'Half Step Down',
		strings: 6,
		category: 'guitar',
		preferFlats: true,
		tuning: [s('D#', 2), s('G#', 2), s('C#', 3), s('F#', 3), s('A#', 3), s('D#', 4)],
	},
	{
		id: 'fstep6',
		name: 'Full Step Down',
		strings: 6,
		category: 'guitar',
		tuning: [s('D', 2), s('G', 2), s('C', 3), s('F', 3), s('A', 3), s('D', 4)],
	},
	{
		id: 'dropc',
		name: 'Drop C',
		strings: 6,
		category: 'guitar',
		tuning: [s('C', 2), s('G', 2), s('C', 3), s('F', 3), s('A', 3), s('D', 4)],
	},
	{
		id: 'dropb',
		name: 'Drop B',
		strings: 6,
		category: 'guitar',
		preferFlats: true,
		tuning: [s('B', 1), s('F#', 2), s('B', 2), s('E', 3), s('G#', 3), s('C#', 4)],
	},
	{
		id: 'openg',
		name: 'Open G',
		strings: 6,
		category: 'guitar',
		tuning: [s('D', 2), s('G', 2), s('D', 3), s('G', 3), s('B', 3), s('D', 4)],
	},
	{
		id: 'opend',
		name: 'Open D',
		strings: 6,
		category: 'guitar',
		tuning: [s('D', 2), s('A', 2), s('D', 3), s('F#', 3), s('A', 3), s('D', 4)],
	},
	{
		id: 'opene',
		name: 'Open E',
		strings: 6,
		category: 'guitar',
		tuning: [s('E', 2), s('B', 2), s('E', 3), s('G#', 3), s('B', 3), s('E', 4)],
	},
	{
		id: 'opena',
		name: 'Open A',
		strings: 6,
		category: 'guitar',
		tuning: [s('E', 2), s('A', 2), s('E', 3), s('A', 3), s('C#', 4), s('E', 4)],
	},
	{
		id: 'dadgad',
		name: 'DADGAD',
		strings: 6,
		category: 'guitar',
		tuning: [s('D', 2), s('A', 2), s('D', 3), s('G', 3), s('A', 3), s('D', 4)],
	},
	{
		id: 'openc',
		name: 'Open C',
		strings: 6,
		category: 'guitar',
		tuning: [s('C', 2), s('G', 2), s('C', 3), s('G', 3), s('C', 4), s('E', 4)],
	},
	// ── Ukulele ───────────────────────────────────────────────────────────────
	{
		id: 'uke_std',
		name: 'Standard (GCEA)',
		strings: 4,
		category: 'ukulele',
		tuning: [s('G', 4), s('C', 4), s('E', 4), s('A', 4)],
	},
	{
		id: 'uke_baritone',
		name: 'Baritone (DGBE)',
		strings: 4,
		category: 'ukulele',
		tuning: [s('D', 3), s('G', 3), s('B', 3), s('E', 4)],
	},
	{
		id: 'uke_low_g',
		name: 'Low G (GCEA)',
		strings: 4,
		category: 'ukulele',
		tuning: [s('G', 3), s('C', 4), s('E', 4), s('A', 4)],
	},
	{
		id: 'uke_d_std',
		name: 'D Tuning (ADF#B)',
		strings: 4,
		category: 'ukulele',
		tuning: [s('A', 4), s('D', 4), s('F#', 4), s('B', 4)],
	},
	{
		id: 'uke_slack',
		name: 'Slack Key (GCEG)',
		strings: 4,
		category: 'ukulele',
		tuning: [s('G', 4), s('C', 4), s('E', 4), s('G', 4)],
	},
	{
		id: 'uke_tenor',
		name: 'Tenor Low G',
		strings: 4,
		category: 'ukulele',
		tuning: [s('G', 3), s('C', 4), s('E', 4), s('A', 4)],
	},
	{
		id: 'uke_open_d',
		name: 'Open D',
		strings: 4,
		category: 'ukulele',
		preferFlats: true,
		tuning: [s('F#', 4), s('D', 4), s('F#', 4), s('A', 4)],
	},

	// ── Bass ──────────────────────────────────────────────────────────────────
	{
		id: 'bass_std4',
		name: 'Standard 4',
		strings: 4,
		category: 'bass',
		tuning: [s('E', 1), s('A', 1), s('D', 2), s('G', 2)],
	},
	{
		id: 'bass_dropd',
		name: 'Drop D',
		strings: 4,
		category: 'bass',
		tuning: [s('D', 1), s('A', 1), s('D', 2), s('G', 2)],
	},
	{
		id: 'bass_hstep',
		name: 'Half Step Down',
		strings: 4,
		category: 'bass',
		preferFlats: true,
		tuning: [s('D#', 1), s('G#', 1), s('C#', 2), s('F#', 2)],
	},
	{
		id: 'bass_fstep',
		name: 'Full Step Down',
		strings: 4,
		category: 'bass',
		tuning: [s('D', 1), s('G', 1), s('C', 2), s('F', 2)],
	},
	{
		id: 'bass_std5',
		name: 'Standard 5',
		strings: 5,
		category: 'bass',
		tuning: [s('B', 0), s('E', 1), s('A', 1), s('D', 2), s('G', 2)],
	},
	{
		id: 'bass_dropd5',
		name: 'Drop D 5',
		strings: 5,
		category: 'bass',
		// Standard 5 with the E string dropped a whole tone to D
		tuning: [s('B', 0), s('D', 1), s('A', 1), s('D', 2), s('G', 2)],
	},
	{
		id: 'bass_std6',
		name: 'Standard 6',
		strings: 6,
		category: 'bass',
		tuning: [s('B', 0), s('E', 1), s('A', 1), s('D', 2), s('G', 2), s('C', 3)],
	},
	{
		id: 'bass_piccolo',
		name: 'Piccolo',
		strings: 4,
		category: 'bass',
		tuning: [s('E', 2), s('A', 2), s('D', 3), s('G', 3)],
	},

	// ── Violin ────────────────────────────────────────────────────────────────
	{
		id: 'violin_std',
		name: 'Standard (GDAE)',
		strings: 4,
		category: 'violin',
		tuning: [s('G', 3), s('D', 4), s('A', 4), s('E', 5)],
	},
	{
		id: 'violin_scordatura_adae',
		name: 'Scordatura (ADAE)',
		strings: 4,
		category: 'violin',
		tuning: [s('A', 3), s('D', 4), s('A', 4), s('E', 5)],
	},
	{
		id: 'violin_scordatura_gdgd',
		name: 'Scordatura (GDGD)',
		strings: 4,
		category: 'violin',
		tuning: [s('G', 3), s('D', 4), s('G', 4), s('D', 5)],
	},
	{
		id: 'violin_scordatura_aeae',
		name: 'Scordatura (AEAE)',
		strings: 4,
		category: 'violin',
		tuning: [s('A', 3), s('E', 4), s('A', 4), s('E', 5)],
	},
]
