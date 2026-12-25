import { ref, watch } from 'vue'
import { LANGUAGES, type AppLanguage } from '../data/languages'
import { CONCERT_PITCH, type NoteNames } from '../data/tunings'
import type { PanelView } from '../panel/scenes'
import { browserStorage, renameKey } from '../services/storage'

export type { AppLanguage, NoteNames, PanelView }

const STORAGE_KEY = 'string-tuner-settings'
/** The key the settings had before it was renamed: anything saved there moves to STORAGE_KEY */
const OLD_STORAGE_KEY = 'accordatore_settings'

export type AppTheme = 'dark' | 'light'

/** The reference pitches (A4) the tuner can be calibrated to, in 1 Hz steps */
export const MIN_REFERENCE_PITCH = 400
export const MAX_REFERENCE_PITCH = 480
/** The frets a capo can be on; 0 is no capo */
export const MAX_CAPO = 12
export const TOLERANCES = [1, 3, 5] as const
export const PANEL_VIEWS = ['needle', 'strobe', 'graph'] as const satisfies readonly PanelView[]

export interface AppSettings {
	theme: AppTheme
	language: AppLanguage
	/** The frequency of A4 (Hz) every string is tuned to: a whole number from 400 to 480 */
	referencePitch: number
	/** In tune within this many cents either way */
	toleranceCents: (typeof TOLERANCES)[number]
	/** The fret the capo is on, 0 for none: every string sounds that many semitones higher */
	capo: number
	noteNames: NoteNames
	/** How the panel shows the pitch */
	view: PanelView
	/** Vibrate when a string is in tune, on devices that can */
	vibrate: boolean
}

function getSystemTheme(): AppTheme {
	return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
}

function getSystemLanguage(): AppLanguage {
	const lang = navigator.language?.split('-')[0]
	if (lang === 'it') return 'it'
	if (lang === 'zh') return 'zh'
	return 'en'
}

const oneOf =
	<T>(...values: readonly T[]) =>
	(value: unknown): value is T =>
		values.includes(value as T)

const wholeFrom =
	(low: number, high: number) =>
	(value: unknown): value is number =>
		Number.isInteger(value) && (value as number) >= low && (value as number) <= high

/** What each setting may be: anything else in the storage is replaced by its default */
const isGood: { [K in keyof AppSettings]: (value: unknown) => value is AppSettings[K] } = {
	theme: oneOf<AppTheme>('dark', 'light'),
	language: oneOf(...LANGUAGES.map(({ code }) => code)),
	referencePitch: wholeFrom(MIN_REFERENCE_PITCH, MAX_REFERENCE_PITCH),
	toleranceCents: oneOf(...TOLERANCES),
	capo: wholeFrom(0, MAX_CAPO),
	noteNames: oneOf<NoteNames>('letters', 'solfege'),
	view: oneOf(...PANEL_VIEWS),
	vibrate: oneOf(true, false),
}

const defaults = (): AppSettings => ({
	theme: getSystemTheme(),
	language: getSystemLanguage(),
	referencePitch: CONCERT_PITCH,
	toleranceCents: 3,
	capo: 0,
	noteNames: 'letters',
	view: 'needle',
	vibrate: true,
})

function readSaved(): Partial<Record<keyof AppSettings, unknown>> {
	try {
		renameKey(browserStorage, OLD_STORAGE_KEY, STORAGE_KEY)
		return JSON.parse(browserStorage.get(STORAGE_KEY) ?? '{}') ?? {}
	} catch {
		return {} // Corrupt data
	}
}

function load(): AppSettings {
	const saved = readSaved()
	const settings = defaults()
	const take = <K extends keyof AppSettings>(key: K) => {
		const value = saved[key]
		if (isGood[key](value)) settings[key] = value as AppSettings[K]
	}
	for (const key of Object.keys(settings) as (keyof AppSettings)[]) take(key)
	return settings
}

// Singleton reactive state
const settings = ref<AppSettings>(load())

watch(settings, (value) => browserStorage.set(STORAGE_KEY, JSON.stringify(value)), { deep: true })

/** A whole number, no further than the limits of its setting */
function toLimits(key: keyof AppSettings, value: number): number {
	const whole = Math.round(value)
	if (key === 'capo') return Math.min(MAX_CAPO, Math.max(0, whole))
	if (key !== 'referencePitch') return value
	return Math.min(MAX_REFERENCE_PITCH, Math.max(MIN_REFERENCE_PITCH, whole))
}

export function useSettings() {
	/** Change one setting. Numbers stop at their limits; anything else that is not good is ignored */
	function setSetting<K extends keyof AppSettings>(key: K, value: AppSettings[K]) {
		const next = typeof value === 'number' ? toLimits(key, value) : value
		if (!isGood[key](next) || next === settings.value[key]) return
		settings.value = { ...settings.value, [key]: next }
	}

	return { settings, setSetting }
}

/** Read-only snapshot for module-level initialisation (e.g. i18n.ts) */
export function loadSettings(): AppSettings {
	return load()
}
