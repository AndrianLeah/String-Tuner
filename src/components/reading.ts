/** What the main screen says, from what is going on: words, colour, arrow and numbers. */
import type { MicProblem, TunerHint } from '../composables/useTuner'
import { noteName, type NoteNames, type TuningPreset } from '../data/tunings'

/** vue-i18n's t, as much of it as is needed here */
type Translate = (key: string, given?: Record<string, unknown>) => string

/** Numbers as the language writes them: 108.2, or 108,2 */
function number(value: number, digits: number, locale: string): string {
	return new Intl.NumberFormat(locale, {
		minimumFractionDigits: digits,
		maximumFractionDigits: digits,
		useGrouping: false,
	}).format(value)
}
export const hertz = (hz: number, t: Translate, locale: string) =>
	t('common.hertz', { n: number(hz, 1, locale) })

export interface Moment {
	tuning: TuningPreset
	names: NoteNames
	listening: boolean
	/** The device is asking for the microphone */
	asking: boolean
	problem: MicProblem | null
	/** In the Android app, not in a browser */
	inApp: boolean
	/** The string the app plays */
	playing: number | null
	/** The string that sounds */
	index: number | null
	locked: number | null
	cents: number | null
	hint: TunerHint
	/** This string has been in tune for long enough */
	confirmed: boolean
	frequency: number | null
	allTuned: boolean
	/** Tenths of a cent, for the views that can show them */
	tenths: boolean
}

export interface Reading {
	title: string
	/** Longer words, in place of a string: what to do about the microphone */
	body?: string
	/** The string, or what else can be done */
	detail: string
	/** The note, for who cannot see the panel; a string has its number instead */
	note?: string
	tone: 'ink' | 'off' | 'ok'
	arrow?: 'up' | 'down'
	cents?: string
	frequency?: string
}

export function readingOf(moment: Moment, t: Translate, locale: string): Reading {
	const { tuning, names, listening, asking, problem, playing, index, locked, cents, hint } = moment
	const say = (key: string, detail = '', given = {}): Reading => ({
		title: t(key, given),
		detail,
		tone: 'ink',
	})
	const nameOf = (i: number) => {
		const { name, sign } = noteName(tuning.tuning[i].note, { flats: tuning.preferFlats, names })
		return name + (sign ?? '')
	}
	const numberOf = (i: number) => tuning.tuning.length - i

	if (asking) return { ...say('mic.asking.title'), body: t('mic.asking.body') }
	if (problem) {
		const body = problem === 'blocked' && moment.inApp ? 'bodyAndroid' : 'body'
		return { ...say(`mic.${problem}.title`), body: t(`mic.${problem}.${body}`) }
	}
	if (playing !== null) {
		const { octave, frequency } = tuning.tuning[playing]
		const detail = tuning.chromatic
			? `${nameOf(playing)}${octave}`
			: t('tuner.string', { n: numberOf(playing) })
		return {
			...say('tuner.playing', detail, { note: nameOf(playing) }),
			frequency: hertz(frequency, t, locale),
		}
	}
	if (!listening) {
		return say('tuner.ready', t(tuning.chromatic ? 'tuner.hearNote' : 'tuner.hearString'))
	}
	if (moment.allTuned) return say('tuner.allTuned')
	const isLocked = locked !== null && locked === index
	const heard = hint !== null && cents !== null
	if (index === null || (!heard && !isLocked)) {
		return tuning.chromatic
			? say('tuner.playNote', t('tuner.anyNote'))
			: say('tuner.pluck', t('tuner.anyString'))
	}

	const string = { n: numberOf(index), note: nameOf(index) }
	if (!heard) return say('tuner.pluckString', t('tuner.locked', string), string)
	const digits = moment.tenths ? 1 : 0
	const rounded = Number(cents.toFixed(digits))
	const sign = rounded > 0 ? '+' : rounded < 0 ? '−' : ''
	const inTune = moment.confirmed ? (tuning.chromatic ? 'inTuneNote' : 'inTune') : 'hintInRange'
	return {
		title: t(
			`tuner.${{ 'too-low': 'hintTooLow', 'too-high': 'hintTooHigh', 'in-range': inTune }[hint]}`,
		),
		detail: tuning.chromatic
			? t('tuner.nearest')
			: t(isLocked ? 'tuner.stringLocked' : 'tuner.string', string),
		note: tuning.chromatic ? string.note + tuning.tuning[index].octave : undefined,
		tone: hint === 'in-range' ? 'ok' : 'off',
		arrow: hint === 'too-low' ? 'up' : hint === 'too-high' ? 'down' : undefined,
		cents: sign + number(Math.abs(rounded), digits, locale),
		frequency: moment.frequency === null ? undefined : hertz(moment.frequency, t, locale),
	}
}
