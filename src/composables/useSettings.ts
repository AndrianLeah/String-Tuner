import { ref, watch } from 'vue'
import { CONCERT_PITCH } from '../data/tunings'
import { browserStorage, renameKey } from '../services/storage'

const STORAGE_KEY = 'string-tuner-settings'
/** The key the settings had before it was renamed: anything saved there moves to STORAGE_KEY */
const OLD_STORAGE_KEY = 'accordatore_settings'

export type AppLanguage = 'en' | 'it' | 'zh'
export type AppTheme = 'dark' | 'light'

/** The reference pitches (A4) the tuner can be calibrated to, in 1 Hz steps, as on pedal tuners */
export const MIN_REFERENCE_PITCH = 436
export const MAX_REFERENCE_PITCH = 445
export const DEFAULT_REFERENCE_PITCH = CONCERT_PITCH

export interface AppSettings {
	theme: AppTheme
	language: AppLanguage
	/** The frequency of A4 (Hz) every string is tuned to: a whole number from 436 to 445 */
	referencePitch: number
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

function isReferencePitch(value: unknown): value is number {
	return (
		typeof value === 'number' &&
		Number.isInteger(value) &&
		value >= MIN_REFERENCE_PITCH &&
		value <= MAX_REFERENCE_PITCH
	)
}

function load(): AppSettings {
	try {
		renameKey(browserStorage, OLD_STORAGE_KEY, STORAGE_KEY)
		const raw = browserStorage.get(STORAGE_KEY)
		if (raw) {
			const parsed = JSON.parse(raw) as Partial<AppSettings>
			return {
				theme:
					parsed.theme === 'light' || parsed.theme === 'dark' ? parsed.theme : getSystemTheme(),
				language:
					parsed.language === 'en' || parsed.language === 'it' || parsed.language === 'zh'
						? parsed.language
						: getSystemLanguage(),
				// Missing in settings saved before the calibration existed: standard pitch
				referencePitch: isReferencePitch(parsed.referencePitch)
					? parsed.referencePitch
					: DEFAULT_REFERENCE_PITCH,
			}
		}
	} catch {
		// Corrupt data — fall through to defaults
	}
	return {
		theme: getSystemTheme(),
		language: getSystemLanguage(),
		referencePitch: DEFAULT_REFERENCE_PITCH,
	}
}

function save(settings: AppSettings) {
	browserStorage.set(STORAGE_KEY, JSON.stringify(settings))
}

// Singleton reactive state
const settings = ref<AppSettings>(load())

watch(settings, (val) => save(val), { deep: true })

export function useSettings() {
	function setTheme(theme: AppTheme) {
		settings.value = { ...settings.value, theme }
	}

	function setLanguage(language: AppLanguage) {
		settings.value = { ...settings.value, language }
	}

	/** Calibrate to A4 = `hz`, rounded to a whole hertz and kept within 436–445 Hz */
	function setReferencePitch(hz: number) {
		if (!Number.isFinite(hz)) return
		const referencePitch = Math.min(
			MAX_REFERENCE_PITCH,
			Math.max(MIN_REFERENCE_PITCH, Math.round(hz)),
		)
		if (referencePitch === settings.value.referencePitch) return
		settings.value = { ...settings.value, referencePitch }
	}

	return { settings, setTheme, setLanguage, setReferencePitch }
}

/** Read-only snapshot for module-level initialisation (e.g. i18n.ts) */
export function loadSettings(): AppSettings {
	return load()
}
