<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import {
	MAX_REFERENCE_PITCH,
	MIN_REFERENCE_PITCH,
	useSettings,
	type AppLanguage,
	type AppTheme,
} from '../composables/useSettings'
import { useTheme } from '../composables/useTheme'
import { i18n } from '../i18n'
import { UiSection, UiSegmentedControl, UiSheet, UiStepper, type SegmentOption } from '../ui'

const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const { isDark, setTheme } = useTheme()
const { settings, setSetting } = useSettings()

const themeOptions = computed<SegmentOption<AppTheme>[]>(() => [
	{ value: 'light', label: t('settings.light'), icon: 'sun' },
	{ value: 'dark', label: t('settings.dark'), icon: 'moon' },
])
const theme = computed<AppTheme>({
	get: () => (isDark.value ? 'dark' : 'light'),
	set: setTheme,
})

// Each language is written in itself
const languageOptions: SegmentOption<AppLanguage>[] = [
	{ value: 'en', label: 'English' },
	{ value: 'it', label: 'Italiano' },
	{ value: 'zh', label: '中文' },
]
const language = computed<AppLanguage>({
	get: () => i18n.global.locale.value as AppLanguage,
	set: (lang) => {
		i18n.global.locale.value = lang
		setSetting('language', lang)
	},
})

// The pitch of A4 the strings are tuned to, as on a pedal tuner: every target follows it
const referencePitch = computed<number>({
	get: () => settings.value.referencePitch,
	set: (hz) => setSetting('referencePitch', hz),
})
</script>

<template>
	<UiSheet :title="t('settings.title')" :close-label="t('common.close')" @close="emit('close')">
		<UiSection :label="t('settings.theme')">
			<UiSegmentedControl
				v-model="theme"
				:options="themeOptions"
				:label="t('settings.theme')"
				size="lg"
			/>
		</UiSection>
		<UiSection :label="t('settings.language')">
			<UiSegmentedControl
				v-model="language"
				:options="languageOptions"
				:label="t('settings.language')"
				size="lg"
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
	</UiSheet>
</template>
