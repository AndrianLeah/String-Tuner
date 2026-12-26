<script setup lang="ts">
/**
 * A question that has to be answered before going on, at the bottom of the screen on a phone. Two
 * answers; Escape or a tap outside takes the question away and changes nothing.
 * Mount it with v-if inside <Transition name="ui-sheet">.
 */
import { useId, useTemplateRef } from 'vue'
import { useModal } from './modal'
import UiButton from './UiButton.vue'

defineProps<{
	title: string
	body: string
	main: { label: string; danger?: boolean }
	quiet: { label: string }
}>()
const emit = defineEmits<{ main: []; quiet: []; cancel: [] }>()

const id = useId()
const onKeydown = useModal(useTemplateRef<HTMLElement>('panel'), () => emit('cancel'))
</script>

<template>
	<div class="ui-scrim" @click.self="emit('cancel')" @keydown="onKeydown">
		<div
			ref="panel"
			class="ui-sheet-panel ui-dialog"
			role="alertdialog"
			aria-modal="true"
			:aria-labelledby="`${id}-title`"
			:aria-describedby="`${id}-body`"
			tabindex="-1"
		>
			<h2 :id="`${id}-title`">{{ title }}</h2>
			<p :id="`${id}-body`">{{ body }}</p>
			<div class="ui-dialog__answers">
				<UiButton block @click="emit('quiet')">{{ quiet.label }}</UiButton>
				<UiButton block :variant="main.danger ? 'danger' : 'main'" @click="emit('main')">
					{{ main.label }}
				</UiButton>
			</div>
		</div>
	</div>
</template>

<style scoped>
.ui-dialog {
	gap: var(--space-2);
	padding-top: 28px;
	padding-bottom: calc(var(--space-6) + env(safe-area-inset-bottom));
}
h2 {
	font: var(--type-title);
	letter-spacing: -0.3px;
	text-wrap: balance;
}
p {
	color: var(--text-secondary);
	font: var(--type-body);
}
.ui-dialog__answers {
	display: flex;
	flex-wrap: wrap;
	gap: var(--space-3);
	margin-top: var(--space-4);
}
/* Two halves; an answer that needs more than its half gets a line of its own */
.ui-dialog__answers > * {
	flex: 1 0 auto;
	width: auto;
	min-width: calc(50% - var(--space-3) / 2);
}
</style>
