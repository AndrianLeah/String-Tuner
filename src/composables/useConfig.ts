import { computed, readonly, ref, watch } from 'vue'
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

function loadFromStorage(): AppConfig {
	try {
		renameKey(browserStorage, OLD_STORAGE_KEY, STORAGE_KEY)
		const raw = browserStorage.get(STORAGE_KEY)
		if (raw) {
			const parsed = JSON.parse(raw) as Partial<AppConfig>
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
		config.value = { ...config.value, selectedTuningId: id }
	}

	/** Keep an own tuning, in the place of the one with this `id` if there is one; its id */
	function saveTuning(own: OwnTuning, id: string = newId()): string {
		const tuning: TuningPreset = {
			...own,
			id,
			name: cleanName(own.name) || i18n.global.t('tuning.mine'),
			strings: own.tuning.length,
		}
		const { customTunings } = config.value
		const isKept = customTunings.some((t) => t.id === id)
		config.value = {
			...config.value,
			customTunings: isKept
				? customTunings.map((t) => (t.id === id ? tuning : t))
				: [...customTunings, tuning],
		}
		return id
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
		ownTunings,
		activeTuning,
		selectTuning,
		saveTuning,
		deleteCustomTuning,
	}
}
