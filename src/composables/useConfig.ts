import { computed, readonly, ref, watch } from 'vue'
import { applyCapo, calibrateTuning, PRESET_TUNINGS, type TuningPreset } from '../data/tunings'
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

function loadFromStorage(): AppConfig {
	try {
		renameKey(browserStorage, OLD_STORAGE_KEY, STORAGE_KEY)
		const raw = browserStorage.get(STORAGE_KEY)
		if (raw) {
			const parsed = JSON.parse(raw) as Partial<AppConfig>
			return {
				selectedTuningId: parsed.selectedTuningId ?? 'std6',
				customTunings: Array.isArray(parsed.customTunings) ? parsed.customTunings : [],
			}
		}
	} catch {
		// ignore parse errors
	}
	return { selectedTuningId: 'std6', customTunings: [] }
}

// Singleton reactive state – shared across all usages of this composable
const config = ref<AppConfig>(loadFromStorage())

watch(
	config,
	(val) => {
		browserStorage.set(STORAGE_KEY, JSON.stringify(val))
	},
	{ deep: true },
)

export function useConfig() {
	const { settings } = useSettings()

	const allTunings = computed<TuningPreset[]>(() => [
		...PRESET_TUNINGS,
		...config.value.customTunings,
	])

	const selectedTuning = computed<TuningPreset>(
		() => allTunings.value.find((t) => t.id === config.value.selectedTuningId) ?? PRESET_TUNINGS[0],
	)
	// Its own computed, so a change of theme or language leaves the tuning (and the tuner) alone
	const referencePitch = computed(() => settings.value.referencePitch)
	const capo = computed(() => settings.value.capo)

	/**
	 * The chosen tuning as it has to sound: up by the capo, and calibrated to the reference pitch
	 * (A4), both from the settings. A new capo or reference gives a new tuning object, which re-aims a running tuner (see useTuner).
	 */
	const activeTuning = computed<TuningPreset>(() =>
		calibrateTuning(applyCapo(selectedTuning.value, capo.value), referencePitch.value),
	)

	function selectTuning(id: string) {
		config.value = { ...config.value, selectedTuningId: id }
	}

	function deleteCustomTuning(id: string) {
		config.value = {
			...config.value,
			customTunings: config.value.customTunings.filter((t) => t.id !== id),
			selectedTuningId:
				config.value.selectedTuningId === id ? 'std6' : config.value.selectedTuningId,
		}
	}

	return {
		config: readonly(config),
		allTunings,
		activeTuning,
		selectTuning,
		deleteCustomTuning,
	}
}
