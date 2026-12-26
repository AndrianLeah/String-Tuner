<script setup lang="ts">
import { onBeforeUnmount } from 'vue'
import { useI18n } from 'vue-i18n'
import { useSettings } from '../composables/useSettings'
import { LANGUAGES, type AppLanguage } from '../data/languages'
import { showLanguage } from '../i18n'
import { UiListRow, UiSheet } from '../ui'

const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const { settings, setSetting } = useSettings()

/** Long enough to see the check drawn */
const CHOSEN_MS = 300
let closing: ReturnType<typeof setTimeout> | undefined
function choose(language: AppLanguage) {
	setSetting('language', language)
	void showLanguage(language)
	clearTimeout(closing)
	closing = setTimeout(() => emit('close'), CHOSEN_MS)
}
onBeforeUnmount(() => clearTimeout(closing))
</script>

<template>
	<UiSheet
		:title="t('settings.language')"
		:close-label="t('common.close')"
		size="lg"
		@close="emit('close')"
	>
		<div class="languages">
			<!-- Read aloud in its own language too -->
			<UiListRow
				v-for="{ code, name } in LANGUAGES"
				:key="code"
				:lang="code"
				:title="name"
				:selected="code === settings.language"
				@select="choose(code)"
			/>
		</div>
	</UiSheet>
</template>

<style scoped>
.languages {
	display: grid;
	gap: 4px var(--space-4);
}
@media (min-width: 640px) {
	.languages {
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}
}
</style>
