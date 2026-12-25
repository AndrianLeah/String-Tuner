<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import {
	MAX_CAPO,
	MAX_REFERENCE_PITCH,
	MIN_REFERENCE_PITCH,
	PANEL_VIEWS,
	TOLERANCES,
	useSettings,
	type AppSettings,
	type AppTheme,
	type NoteNames,
	type PanelView,
} from '../composables/useSettings'
import { useTheme } from '../composables/useTheme'
import { LANGUAGES } from '../data/languages'
import MiniPanel from '../panel/MiniPanel.vue'
import {
	UiMark,
	UiSection,
	UiSegmentedControl,
	UiSheet,
	UiStepper,
	UiToggle,
	type SegmentOption,
} from '../ui'
import LanguageList from './LanguageList.vue'

const emit = defineEmits<{ close: [] }>()
const { t, locale } = useI18n()
const { setTheme } = useTheme()
const { settings, setSetting } = useSettings()

/** A setting as a control changes it: at once, and kept */
const settingOf = <K extends keyof AppSettings>(key: K) =>
	computed<AppSettings[K]>({
		get: () => settings.value[key],
		set: (value) => setSetting(key, value),
	})

const view = settingOf('view')
const viewOptions = computed<SegmentOption<PanelView>[]>(() =>
	PANEL_VIEWS.map((value) => ({ value, label: t(`settings.${value}`) })),
)

const tolerance = computed({
	get: () => String(settings.value.toleranceCents),
	set: (cents) => setSetting('toleranceCents', Number(cents) as (typeof TOLERANCES)[number]),
})
/** The first one says what the numbers are */
const toleranceOptions = computed<SegmentOption[]>(() =>
	TOLERANCES.map((n, i) => ({
		value: String(n),
		label: i === 0 ? t('settings.cents', { n }) : `±${n}`,
	})),
)

const referencePitch = settingOf('referencePitch')
const capo = settingOf('capo')
const capoText = computed(() =>
	capo.value === 0 ? t('settings.noCapo') : t('settings.capoOn', { n: capo.value }),
)

const noteNames = settingOf('noteNames')
const noteNameOptions: SegmentOption<NoteNames>[] = [
	{ value: 'letters', label: 'C D E' },
	{ value: 'solfege', label: 'Do Re Mi' },
]

const vibrate = settingOf('vibrate')
const canVibrate = 'vibrate' in navigator

const theme = computed<AppTheme>({
	get: () => settings.value.theme,
	set: setTheme,
})
const themeOptions = computed<SegmentOption<AppTheme>[]>(() => [
	{ value: 'light', label: t('settings.light') },
	{ value: 'dark', label: t('settings.dark') },
])

const languagesOpen = ref(false)
const language = computed(() => LANGUAGES.find(({ code }) => code === locale.value)?.name)
</script>

<template>
	<UiSheet
		:title="t('settings.title')"
		:close-label="t('common.close')"
		size="lg"
		@close="emit('close')"
	>
		<div class="settings">
			<div class="settings__half">
				<UiSection :label="t('settings.panel')">
					<UiSegmentedControl v-model="view" :options="viewOptions" :label="t('settings.panel')">
						<template #picture="{ option }"><MiniPanel :view="option.value" /></template>
					</UiSegmentedControl>
				</UiSection>
				<UiSection :label="t('settings.tolerance')">
					<UiSegmentedControl
						v-model="tolerance"
						:options="toleranceOptions"
						:label="t('settings.tolerance')"
					/>
				</UiSection>
				<UiSection :label="t('settings.referencePitch')">
					<UiStepper
						v-model="referencePitch"
						:min="MIN_REFERENCE_PITCH"
						:max="MAX_REFERENCE_PITCH"
						:label="t('settings.referencePitch')"
						:value-text="t('settings.referencePitchValue', { hz: referencePitch })"
						:decrement-label="t('settings.referencePitchDown')"
						:increment-label="t('settings.referencePitchUp')"
					/>
				</UiSection>
				<UiSection :label="t('settings.capo')">
					<UiStepper
						v-model="capo"
						:min="0"
						:max="MAX_CAPO"
						:label="t('settings.capo')"
						:value-text="capoText"
						:decrement-label="t('settings.capoDown')"
						:increment-label="t('settings.capoUp')"
					/>
				</UiSection>
			</div>
			<div class="settings__half">
				<UiSection :label="t('settings.noteNames')">
					<UiSegmentedControl
						v-model="noteNames"
						:options="noteNameOptions"
						:label="t('settings.noteNames')"
					/>
				</UiSection>
				<UiToggle v-if="canVibrate" v-model="vibrate" :label="t('settings.vibrate')" />
				<UiSection :label="t('settings.theme')">
					<UiSegmentedControl
						v-model="theme"
						:options="themeOptions"
						:label="t('settings.theme')"
					/>
				</UiSection>
				<UiSection :label="t('settings.language')">
					<button
						type="button"
						class="language-button"
						aria-haspopup="dialog"
						:aria-label="`${t('settings.language')}: ${language}`"
						@click="languagesOpen = true"
					>
						{{ language }}
						<UiMark name="chevron" />
					</button>
				</UiSection>
			</div>
		</div>

		<Transition name="ui-sheet">
			<LanguageList v-if="languagesOpen" @close="languagesOpen = false" />
		</Transition>
	</UiSheet>
</template>

<style scoped>
.settings {
	display: grid;
	gap: var(--space-5) var(--space-10);
}
.settings__half {
	display: grid;
	align-content: start;
	gap: var(--space-5);
	min-width: 0;
}
@media (min-width: 640px) {
	.settings {
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}
}

.language-button {
	display: flex;
	align-items: center;
	justify-content: space-between;
	height: var(--size-control);
	padding: 0 var(--space-4);
	border: none;
	border-radius: var(--radius-control);
	background: var(--surface-field);
	color: var(--text-primary);
	font: var(--type-main);
	cursor: pointer;
}
.language-button .ui-mark {
	color: var(--text-secondary);
}
</style>
