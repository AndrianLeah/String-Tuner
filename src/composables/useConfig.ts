import { computed, readonly, ref } from 'vue'
import {
	applyCapo,
	calibrateTuning,
	CHROMATIC,
	PRESET_TUNINGS,
	type TuningPreset,
} from '../data/tunings'
import { cleanName, readSavedTuning, type OwnTuning } from '../data/ownTuning'
import { i18n } from '../i18n'
import { browserStorage, renameKey } from '../services/storage'
import { useSettings } from './useSettings'

const STORAGE_KEY = 'string-tuner-config'
/**
 * The key the config had before it was renamed: anything saved there, custom tunings included,
 * moves to STORAGE_KEY
 */
const OLD_STORAGE_KEY = 'accordatore_config'

export interface AppConfig {
	selectedTuningId: string
	customTunings: TuningPreset[]
}

function read(saved: string | null): AppConfig {
	try {
		if (saved) {
			const parsed = JSON.parse(saved) as Partial<AppConfig>
			return {
				selectedTuningId: parsed.selectedTuningId ?? 'std6',
				customTunings: Array.isArray(parsed.customTunings)
					? parsed.customTunings.flatMap((saved) => readSavedTuning(saved) ?? [])
					: [],
			}
		}
	} catch {
		// ignore parse errors
	}
	return { selectedTuningId: 'std6', customTunings: [] }
}

/** Unlike any other, on this device: crypto.randomUUID is missing on pages that are not secure */
const newId = () => `own-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

// Singleton reactive state – shared across all usages of this composable
renameKey(browserStorage, OLD_STORAGE_KEY, STORAGE_KEY)
/** What the storage held when it was last read or written here */
let known = browserStorage.get(STORAGE_KEY)
const config = ref<AppConfig>(read(known))

/**
 * The app can be open twice, as when a shared tuning opens in a new tab: what the other one saved
 * comes in here. The tuning chosen here stays, since it may be the one being tuned.
 */
function catchUp() {
	const saved = browserStorage.get(STORAGE_KEY)
	if (saved === null || saved === known) return
	known = saved
	const { customTunings } = read(saved)
	if (JSON.stringify(customTunings) === JSON.stringify(config.value.customTunings)) return
	config.value = { ...config.value, customTunings }
}
globalThis.addEventListener?.('storage', catchUp)

function change(edit: (now: AppConfig) => AppConfig) {
	catchUp()
	config.value = edit(config.value)
	browserStorage.set(STORAGE_KEY, JSON.stringify(config.value))
	// Read back, because it may not have been written
	known = browserStorage.get(STORAGE_KEY)
}

export function useConfig() {
	const { settings } = useSettings()

	const ownTunings = computed<readonly TuningPreset[]>(() => config.value.customTunings)

	const selectedTuning = computed<TuningPreset>(
		() =>
			[CHROMATIC, ...PRESET_TUNINGS, ...ownTunings.value].find(
				(t) => t.id === config.value.selectedTuningId,
			) ?? PRESET_TUNINGS[0],
	)
	// Its own computed, so a change of theme or language leaves the tuning (and the tuner) alone
	const referencePitch = computed(() => settings.value.referencePitch)
	const capo = computed(() => settings.value.capo)

	/**
	 * The chosen tuning as it has to sound: up by the capo, and calibrated to the reference pitch
	 * (A4), both from the settings. A new capo or reference gives a new tuning object, which
	 * re-aims a running tuner (see useTuner).
	 */
	const activeTuning = computed<TuningPreset>(() =>
		calibrateTuning(applyCapo(selectedTuning.value, capo.value), referencePitch.value),
	)

	function selectTuning(id: string) {
		change((now) => ({ ...now, selectedTuningId: id }))
	}

	/** Keep an own tuning, in the place of the one with this `id` if there is one; its id */
	function saveTuning(own: OwnTuning, id: string = newId()): string {
		const tuning: TuningPreset = {
			...own,
			id,
			name: cleanName(own.name) || i18n.global.t('tuning.mine'),
			strings: own.tuning.length,
		}
		change((now) => ({
			...now,
			customTunings: now.customTunings.some((t) => t.id === id)
				? now.customTunings.map((t) => (t.id === id ? tuning : t))
				: [...now.customTunings, tuning],
		}))
		return id
	}

	function deleteCustomTuning(id: string) {
		change((now) => ({
			customTunings: now.customTunings.filter((t) => t.id !== id),
			selectedTuningId: now.selectedTuningId === id ? 'std6' : now.selectedTuningId,
		}))
	}

	return {
		config: readonly(config),
		ownTunings,
		activeTuning,
		selectTuning,
		saveTuning,
		deleteCustomTuning,
	}
}
