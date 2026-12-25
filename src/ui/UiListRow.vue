<script setup lang="ts">
import UiMark from './UiMark.vue'

/**
 * A row to choose in a list; the chosen one is dark on light with a check that draws itself.
 * Slots: the default one is the second line, `meta` a word at the end, `action` a key at the very
 * end (kept outside the row's own button).
 */
defineProps<{
	title: string
	selected?: boolean
}>()
const emit = defineEmits<{ select: [] }>()
</script>

<template>
	<div class="ui-list-row" :class="{ 'is-selected': selected }">
		<button
			type="button"
			class="ui-list-row__main"
			:aria-current="selected || undefined"
			@click="emit('select')"
		>
			<span class="ui-list-row__words">
				<span class="ui-list-row__title">{{ title }}</span>
				<span v-if="$slots.default" class="ui-list-row__second"><slot /></span>
			</span>
			<span v-if="$slots.meta" class="ui-list-row__meta"><slot name="meta" /></span>
			<UiMark v-if="selected" name="check" />
		</button>
		<div v-if="$slots.action" class="ui-list-row__action"><slot name="action" /></div>
	</div>
</template>

<style scoped>
.ui-list-row {
	display: flex;
	align-items: center;
	border-radius: var(--radius-row);
	color: var(--text-primary);
	transition:
		background var(--duration-quick),
		color var(--duration-quick),
		transform var(--duration-quick) var(--ease-out);
}
.ui-list-row__main {
	flex: 1;
	min-width: 0;
	min-height: 72px;
	display: flex;
	align-items: center;
	gap: var(--space-3);
	padding: var(--space-2) var(--space-4);
	border: none;
	border-radius: inherit;
	background: none;
	color: inherit;
	text-align: start;
	cursor: pointer;
}
/* One line only: not as high */
.ui-list-row__main:not(:has(.ui-list-row__second)) {
	min-height: 56px;
}
.ui-list-row__action {
	display: flex;
	padding-inline-end: var(--space-3);
}

.ui-list-row__words {
	flex: 1;
	min-width: 0;
}
.ui-list-row__title,
.ui-list-row__second {
	display: block;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
.ui-list-row__title {
	font: var(--type-main);
}
.ui-list-row__second,
.ui-list-row__meta {
	color: var(--text-secondary);
	font: var(--type-small);
	letter-spacing: 0.2px;
}
.ui-list-row__meta {
	flex: none;
}

/* A narrow list: the small print under the name says more than the one beside it */
@media (max-width: 374px), (min-width: 640px) and (max-width: 719px) {
	.ui-list-row:has(.ui-list-row__second) .ui-list-row__meta {
		display: none;
	}
}

@media (hover: hover) {
	.ui-list-row:hover {
		background: var(--surface-control);
	}
}
.ui-list-row:has(.ui-list-row__main:active) {
	transform: scale(0.985);
}
.is-selected.ui-list-row {
	background: var(--text-primary);
	color: var(--text-inverse);
}
.is-selected .ui-list-row__second,
.is-selected .ui-list-row__meta {
	color: inherit;
}
.is-selected .ui-mark {
	stroke-dasharray: 1;
	animation: ui-draw 240ms var(--ease-out) 40ms backwards;
}
</style>
