/**
 * Tunings made by the player: their strings, one semitone or one cent at a time, and the text
 * that carries one inside a link. A link can come from anyone, and so can what is in the storage:
 * nothing is taken from either without checking it.
 */
import {
	CONCERT_PITCH,
	INSTRUMENT_CATEGORIES,
	NOTE_ORDER,
	type InstrumentCategory,
	type TuningPreset,
	type TuningString,
} from './tunings'

export type OwnTuning = Pick<TuningPreset, 'name' | 'category' | 'preferFlats' | 'tuning'>

export const MAX_STRINGS = 8
export const MAX_CENTS = 50
/** In characters as one sees them written, emoji included */
export const MAX_NAME = 40
/** MIDI numbers of B0 and E5: with the capo on fret 12 the highest is E6, as far as the app hears */
export const LOWEST_NOTE = 23
export const HIGHEST_NOTE = 76
/** A new string is a fourth below the thickest */
const FOURTH = 5

const between = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))

export function stringAt(midi: number, cents = 0): TuningString {
	return {
		note: NOTE_ORDER[midi % 12],
		octave: Math.floor(midi / 12) - 1,
		frequency: CONCERT_PITCH * 2 ** ((midi - 69 + cents / 100) / 12),
		...(cents === 0 ? {} : { cents }),
	}
}

export function midiOf({ note, octave }: TuningString): number {
	return (octave + 1) * 12 + NOTE_ORDER.indexOf(note as (typeof NOTE_ORDER)[number])
}

/** The string some semitones away, as far as B0 or E5 */
export function move(string: TuningString, semitones: number): TuningString {
	return stringAt(between(midiOf(string) + semitones, LOWEST_NOTE, HIGHEST_NOTE), string.cents)
}

/** The string some cents away, as far as 50 from its note */
export function fine(string: TuningString, cents: number): TuningString {
	return stringAt(midiOf(string), between((string.cents ?? 0) + cents, -MAX_CENTS, MAX_CENTS))
}

export function addString(tuning: readonly TuningString[]): TuningString[] {
	if (tuning.length >= MAX_STRINGS) return [...tuning]
	return [stringAt(Math.max(LOWEST_NOTE, midiOf(tuning[0]) - FOURTH)), ...tuning]
}

export function removeString(tuning: readonly TuningString[]): TuningString[] {
	return tuning.length > 1 ? tuning.slice(1) : [...tuning]
}

/** One line, without what cannot be seen, and not too long */
export function cleanName(name: string): string {
	const line = name.replace(/[\p{Cc}\s]+/gu, ' ').trim()
	return [...line].slice(0, MAX_NAME).join('').trim()
}

const VERSION = 1

/** The tuning as text for an address: base64url of [version, instrument, name, strings, flats] */
export function encodeTuning({ name, category, tuning, preferFlats }: OwnTuning): string {
	const strings = tuning.map((string) => [midiOf(string), string.cents ?? 0])
	const content = [VERSION, category, name, strings, ...(preferFlats ? [1] : [])]
	const bytes = new TextEncoder().encode(JSON.stringify(content))
	return btoa(String.fromCharCode(...bytes))
		.replace(/\+/g, '-')
		.replace(/\//g, '_')
		.replace(/=+$/, '')
}

/** The tuning in a link, or null when there is anything wrong with it */
export function decodeTuning(text: string): OwnTuning | null {
	const content = unpack(text)
	if (!Array.isArray(content)) return null
	const [version, category, name, strings, flats] = content as unknown[]
	if (version !== VERSION || !isCategory(category) || typeof name !== 'string') return null
	if (!Array.isArray(strings) || strings.length < 1 || strings.length > MAX_STRINGS) return null
	if (!strings.every(isPackedString)) return null
	return {
		name: cleanName(name),
		category,
		...(flats === 1 ? { preferFlats: true } : {}),
		tuning: strings.map(([midi, cents]) => stringAt(midi, cents)),
	}
}

function unpack(text: string): unknown {
	try {
		const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'))
		const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0))
		return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
	} catch {
		return null
	}
}

const isCategory = (value: unknown): value is InstrumentCategory =>
	INSTRUMENT_CATEGORIES.includes(value as InstrumentCategory)

const isWhole = (value: unknown, low: number, high: number): value is number =>
	Number.isInteger(value) && (value as number) >= low && (value as number) <= high

const isPackedString = (value: unknown): value is [midi: number, cents: number] =>
	Array.isArray(value) &&
	isWhole(value[0], LOWEST_NOTE, HIGHEST_NOTE) &&
	isWhole(value[1], -MAX_CENTS, MAX_CENTS)

/** An own tuning from the storage as it was saved, or null when the tuner could not use it */
export function readSavedTuning(value: unknown): TuningPreset | null {
	if (typeof value !== 'object' || value === null) return null
	const { id, name, category, tuning } = value as Partial<Record<keyof TuningPreset, unknown>>
	if (typeof id !== 'string' || typeof name !== 'string' || !isCategory(category)) return null
	if (!Array.isArray(tuning) || tuning.length < 1 || !tuning.every(isSavedString)) return null
	return { ...(value as TuningPreset), strings: tuning.length }
}

function isSavedString(value: unknown): value is TuningString {
	if (typeof value !== 'object' || value === null) return false
	const { note, octave, frequency } = value as Partial<TuningString>
	return (
		NOTE_ORDER.includes(note as (typeof NOTE_ORDER)[number]) &&
		Number.isInteger(octave) &&
		Number.isFinite(frequency) &&
		(frequency as number) > 0
	)
}
