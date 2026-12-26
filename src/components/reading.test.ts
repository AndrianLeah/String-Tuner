// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest'
import { CHROMATIC, PRESET_TUNINGS, type TuningPreset } from '../data/tunings'
import { i18n, showLanguage } from '../i18n'
import { readingOf, type Moment } from './reading'

const guitar = PRESET_TUNINGS.find((t) => t.id === 'std6') as TuningPreset
const REST: Moment = {
	tuning: guitar,
	names: 'letters',
	listening: false,
	asking: false,
	problem: null,
	inApp: false,
	playing: null,
	index: null,
	locked: null,
	cents: null,
	hint: null,
	confirmed: false,
	frequency: null,
	allTuned: false,
	tenths: false,
}
const A2 = { listening: true, index: 1, frequency: 108.23, cents: -28.4, hint: 'too-low' } as const

const read = (moment: Partial<Moment>) => {
	const { t, locale } = i18n.global
	return readingOf({ ...REST, ...moment }, t, locale.value)
}
afterEach(() => void (i18n.global.locale.value = 'en'))

describe('what the screen says', () => {
	const D3 = { listening: true, index: 2, locked: 2 }
	it.each<[string, Partial<Moment>, string, string]>([
		['nothing is on', {}, 'Ready to tune', 'Tap a string to hear it'],
		['a string plays', { playing: 0 }, 'Playing E', 'String 6'],
		['it listens', { listening: true }, 'Pluck a string', 'Any string, in any order'],
		['a string is low', A2, 'Tune up', 'String 5'],
		['a string is high', { ...A2, cents: 22, hint: 'too-high' }, 'Tune down', 'String 5'],
		['it is in range', { ...A2, cents: 1, hint: 'in-range' }, 'Hold steady…', 'String 5'],
		[
			'it is confirmed',
			{ ...A2, cents: 1, hint: 'in-range', confirmed: true },
			'In tune',
			'String 5',
		],
		['a locked string waits', D3, 'Pluck string 4', 'Locked. Tap D to unlock'],
		[
			'a locked string sounds',
			{ ...D3, cents: 22, hint: 'too-high', frequency: 148.7 },
			'Tune down',
			'String 4, locked',
		],
		['all are in tune', { listening: true, allTuned: true }, 'All strings in tune!', ''],
		['chromatic waits', { tuning: CHROMATIC, listening: true }, 'Play a note', 'Any note'],
		['chromatic hears a note', { ...A2, tuning: CHROMATIC, index: 43 }, 'Tune up', 'Nearest note'],
	])('when %s', (_, moment, title, detail) => {
		expect(read(moment)).toMatchObject({ title, detail })
	})

	it.each(['blocked', 'missing', 'busy', 'failed', 'lost', 'silent'] as const)(
		'when the microphone is %s: what is wrong and what to do',
		(problem) => {
			const { title, body } = read({ problem })
			expect(title).toBe(i18n.global.t(`mic.${problem}.title`))
			expect(body).toBe(i18n.global.t(`mic.${problem}.body`))
			expect(read({ problem, inApp: true }).body).toBe(
				i18n.global.t(problem === 'blocked' ? 'mic.blocked.bodyAndroid' : `mic.${problem}.body`),
			)
		},
	)

	it('while the device asks for the microphone, over anything that went wrong before', () => {
		expect(read({ asking: true, problem: 'blocked' }).title).toBe('Allow the microphone')
	})
})

describe('the numbers', () => {
	const cents = (value: number, tenths = false) => read({ ...A2, cents: value, tenths }).cents

	it('are whole cents with their sign: − as a minus, not a hyphen', () => {
		expect([-28.4, 0.6, 1.4, -0.3, 0].map((c) => cents(c))).toEqual(['−28', '+1', '+1', '0', '0'])
	})

	it('are tenths on the strobe and the graph', () => {
		expect([-4.24, 12.36, 0.02, -0.02].map((c) => cents(c, true))).toEqual([
			'−4.2',
			'+12.4',
			'0.0',
			'0.0',
		])
	})

	it('have the frequency next to them, in the way of the language', async () => {
		expect(read(A2).frequency).toBe('108.2 Hz')
		await showLanguage('it')
		expect(read({ ...A2, tenths: true })).toMatchObject({ frequency: '108,2 Hz', cents: '−28,4' })
	})

	it('of a string that plays: its frequency, no cents', () => {
		const reading = read({ playing: 0 })
		expect(reading.frequency).toBe('82.4 Hz')
		expect(reading.cents).toBeUndefined()
	})
})

describe('colour and arrow', () => {
	it.each([
		['too-low', 'off', 'up'],
		['too-high', 'off', 'down'],
		['in-range', 'ok', undefined],
	] as const)('%s: %s, arrow %s', (hint, tone, arrow) => {
		expect(read({ ...A2, hint })).toMatchObject({ tone, arrow })
	})

	it('a string that has just been plucked has no advice yet: nothing changes until it has', () => {
		expect(read({ ...A2, hint: null, cents: null })).toMatchObject({
			title: 'Pluck a string',
			detail: 'Any string, in any order',
		})
	})
})

describe('names', () => {
	it('are the ones chosen in the settings, with the sign of the tuning', () => {
		const half = PRESET_TUNINGS.find((t) => t.id === 'hstep6') as TuningPreset
		expect(read({ tuning: half, playing: 0 }).title).toBe('Playing E♭')
		expect(read({ tuning: half, playing: 0, names: 'solfege' }).title).toBe('Playing Mi♭')
	})

	it('a note is "Accordato" and a string is "Accordata"', async () => {
		await showLanguage('it')
		const inTune = { ...A2, cents: 0, hint: 'in-range', confirmed: true } as const
		expect(read(inTune).title).toBe('Accordata')
		expect(read({ ...inTune, tuning: CHROMATIC, index: 43 }).title).toBe('Accordato')
	})

	it('a note of the chromatic tuning says its octave when it plays: it has no number', () => {
		expect(read({ tuning: CHROMATIC, playing: 46 })).toMatchObject({
			title: 'Playing A',
			detail: 'A4',
		})
	})
})
