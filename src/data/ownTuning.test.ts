import { describe, expect, it } from 'vitest'
import {
	addString,
	decodeTuning,
	encodeTuning,
	fine,
	HIGHEST_NOTE,
	LOWEST_NOTE,
	MAX_STRINGS,
	midiOf,
	move,
	readSavedTuning,
	removeString,
	stringAt,
	type OwnTuning,
} from './ownTuning'
import { PRESET_TUNINGS } from './tunings'

const names = (list: readonly { note: string; octave: number }[]) =>
	list.map((s) => `${s.note}${s.octave}`).join(' ')

describe('one string', () => {
	it('is a note and how many cents from it, both in its frequency', () => {
		expect(stringAt(45)).toEqual({ note: 'A', octave: 2, frequency: 110 })
		const sharp = stringAt(45, 7)
		expect(sharp).toMatchObject({ note: 'A', octave: 2, cents: 7 })
		expect(sharp.frequency).toBeCloseTo(110 * 2 ** (7 / 1200), 10)
	})

	it('of every ready-made tuning is the same string', () => {
		for (const { tuning } of PRESET_TUNINGS) {
			for (const string of tuning) {
				const same = stringAt(midiOf(string))
				expect(same).toMatchObject({ note: string.note, octave: string.octave })
				expect(same.frequency).toBeCloseTo(string.frequency, 10)
			}
		}
	})

	it('moves by semitones, its cents with it, and stops at B0 and at E5', () => {
		expect(move(stringAt(45, -3), 2)).toEqual(stringAt(47, -3))
		expect(names([move(stringAt(24), -5), move(stringAt(75), 5)])).toBe('B0 E5')
		expect([LOWEST_NOTE, HIGHEST_NOTE]).toEqual([23, 76])
	})

	it('moves by cents, and stops at 50 either way', () => {
		expect(fine(stringAt(45), 1)).toEqual(stringAt(45, 1))
		expect(fine(stringAt(45, 1), -1)).toEqual(stringAt(45))
		expect(fine(stringAt(45, 49), 3).cents).toBe(50)
		expect(fine(stringAt(45, -49), -3).cents).toBe(-50)
	})
})

describe('more and fewer strings', () => {
	const standard = PRESET_TUNINGS[0].tuning

	it('a new one goes on the thick side, a fourth below, never under B0', () => {
		expect(names(addString(standard))).toBe('B1 E2 A2 D3 G3 B3 E4')
		expect(names(addString([stringAt(25)]))).toBe('B0 C#1')
	})

	it('the thickest one goes first, the last one never', () => {
		expect(names(removeString(standard))).toBe('A2 D3 G3 B3 E4')
		expect(names(removeString([stringAt(45)]))).toBe('A2')
	})

	it('up to eight', () => {
		let list = standard
		for (let i = 0; i < 5; i++) list = addString(list)
		expect(list).toHaveLength(MAX_STRINGS)
	})
})

describe('a tuning inside a link', () => {
	const mine: OwnTuning = {
		name: 'Drop D, my way',
		category: 'guitar',
		tuning: [
			stringAt(38, -4),
			stringAt(45),
			stringAt(50),
			stringAt(55),
			stringAt(59),
			stringAt(64, 50),
		],
	}

	it.each(['Drop D, my way', 'Été', '弦の調弦', '🎸🪕', '100% <b>&"', ''])(
		'comes back whole: %s',
		(name) => {
			const text = encodeTuning({ ...mine, name })
			expect(text).toMatch(/^[\w-]+$/) // nothing an address would change
			expect(decodeTuning(text)).toEqual({ ...mine, name })
		},
	)

	it('keeps flat names', () => {
		expect(decodeTuning(encodeTuning({ ...mine, preferFlats: true }))).toEqual({
			...mine,
			preferFlats: true,
		})
	})

	const pack = (value: unknown) =>
		btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(value))))
			.replace(/\+/g, '-')
			.replace(/\//g, '_')
			.replace(/=+$/, '')
	const E = [40, 0]

	it.each([
		['nothing', ''],
		['not base64', '%%%'],
		['not JSON', 'aGVsbG8'],
		['null', pack(null)],
		['an object', pack({ name: 'x' })],
		['a later version', pack([2, 'guitar', 'x', [E]])],
		['no strings', pack([1, 'guitar', 'x', []])],
		['nine strings', pack([1, 'guitar', 'x', Array(9).fill(E)])],
		['a note under B0', pack([1, 'guitar', 'x', [[22, 0]]])],
		['a note over E5', pack([1, 'guitar', 'x', [[77, 0]]])],
		['half a note', pack([1, 'guitar', 'x', [[40.5, 0]]])],
		['51 cents', pack([1, 'guitar', 'x', [[40, 51]]])],
		['half a cent', pack([1, 'guitar', 'x', [[40, 0.5]]])],
		['cents in words', pack([1, 'guitar', 'x', [[40, '5']]])],
		['an unknown instrument', pack([1, 'banjo', 'x', [E]])],
		['an instrument every object has', pack([1, 'constructor', 'x', [E]])],
		['a name that is no text', pack([1, 'guitar', 7, [E]])],
	])('is refused: %s', (_what, text) => {
		expect(decodeTuning(text)).toBeNull()
	})

	it('cuts a name at 40 characters, never through one', () => {
		const name = '🎸'.repeat(60)
		expect(decodeTuning(pack([1, 'guitar', name, [E]]))?.name).toBe('🎸'.repeat(40))
	})

	it('a name is one line of text, whatever it holds', () => {
		expect(decodeTuning(pack([1, 'guitar', '  <img onerror=x>\n\u0000 y ', [E]]))?.name).toBe(
			'<img onerror=x> y',
		)
	})
})

describe('what is found in the storage', () => {
	const saved = {
		id: 'own-1',
		name: 'Mine',
		strings: 1,
		category: 'bass',
		tuning: [stringAt(28, 4)],
	}

	it('a good one is kept as it is', () => {
		expect(readSavedTuning(saved)).toEqual(saved)
	})

	it.each([
		['nothing', null],
		['no name', { ...saved, name: undefined }],
		['no id', { ...saved, id: undefined }],
		['an unknown instrument', { ...saved, category: 'banjo' }],
		['no strings', { ...saved, tuning: [] }],
		['a string without a frequency', { ...saved, tuning: [{ note: 'E', octave: 2 }] }],
		[
			'a frequency that is no number',
			{ ...saved, tuning: [{ note: 'E', octave: 2, frequency: null }] },
		],
		['a note that is none', { ...saved, tuning: [{ note: 'H', octave: 2, frequency: 80 }] }],
	])('a broken one is not: %s', (_what, value) => {
		expect(readSavedTuning(value)).toBeNull()
	})

	it('counts the strings again', () => {
		expect(readSavedTuning({ ...saved, strings: 'six' })?.strings).toBe(1)
	})
})
