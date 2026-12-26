<script setup lang="ts">
/**
 * A round-ended button with words.
 *  - main: the one thing to do next in a view
 *  - plain: everything else
 *  - danger: what cannot be undone
 * The default slot is the label; `mark` goes before it (UiMark).
 */
withDefaults(
	defineProps<{
		variant?: 'main' | 'plain' | 'danger'
		/** 48 in a line of text, 56 in a sheet, 64 for Start */
		size?: 48 | 56 | 64
		block?: boolean
		loading?: boolean
		disabled?: boolean
	}>(),
	{ variant: 'plain', size: 56 },
)
</script>

<template>
	<button
		type="button"
		class="ui-button"
		:class="[`ui-button--${variant}`, `ui-button--${size}`, { 'ui-button--block': block }]"
		:disabled="disabled || loading"
		:aria-busy="loading || undefined"
	>
		<slot name="mark" />
		<span class="ui-button__label"><slot /></span>
	</button>
</template>

<style scoped>
.ui-button {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	gap: var(--space-1);
	min-width: 0;
	padding: 0 var(--space-5);
	border: none;
	border-radius: var(--radius-full);
	background: var(--surface-control);
	color: var(--text-primary);
	font: var(--type-main);
	white-space: nowrap;
	cursor: pointer;
	touch-action: manipulation;
	transition:
		background var(--duration-base),
		color var(--duration-base),
		opacity var(--duration-quick),
		transform var(--duration-quick) var(--ease-out);
}
.ui-button--48 {
	height: var(--size-key);
	font: var(--type-label);
}
.ui-button--56 {
	height: var(--size-button);
}
.ui-button--64 {
	height: var(--size-main);
}
.ui-button--block {
	display: flex;
	width: 100%;
}
.ui-button--main {
	background: var(--text-primary);
	color: var(--text-inverse);
}
.ui-button--danger {
	background: var(--state-off);
	color: var(--text-inverse);
}

.ui-button__label {
	overflow: hidden;
	text-overflow: ellipsis;
}

@media (max-width: 374px) {
	.ui-button {
		padding-inline: var(--space-4);
	}
}
@media (hover: hover) {
	.ui-button--plain:hover:not(:disabled) {
		background: var(--surface-separator);
	}
}
.ui-button:active:not(:disabled) {
	transform: scale(0.96);
}
.ui-button:disabled {
	opacity: 0.4;
	cursor: default;
}
/* Waiting is not being unavailable: it takes the quiet colours, at full strength */
.ui-button[aria-busy='true']:disabled {
	background: var(--surface-control);
	color: var(--text-primary);
	opacity: 1;
}
</style>
