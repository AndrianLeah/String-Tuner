<script setup lang="ts">
/** A setting that is on or off: the whole row is the switch. */
defineProps<{ label: string }>()
const model = defineModel<boolean>({ required: true })
</script>

<template>
	<button
		type="button"
		class="ui-toggle"
		role="switch"
		:aria-checked="model"
		@click="model = !model"
	>
		{{ label }}
		<span class="ui-toggle__track" aria-hidden="true"><span class="ui-toggle__knob" /></span>
	</button>
</template>

<style scoped>
.ui-toggle {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: var(--space-4);
	width: 100%;
	min-height: var(--size-control);
	padding: 0;
	border: none;
	border-radius: var(--radius-segment);
	background: none;
	color: var(--text-primary);
	font: var(--type-label);
	text-align: start;
	cursor: pointer;
}

.ui-toggle__track {
	position: relative;
	flex: none;
	width: 56px;
	height: 32px;
	border-radius: var(--radius-full);
	background: var(--surface-control);
	transition: background var(--duration-base);
}
.ui-toggle__knob {
	position: absolute;
	top: 4px;
	inset-inline-start: 4px;
	width: 24px;
	height: 24px;
	border-radius: var(--radius-full);
	background: var(--text-secondary);
	transition:
		inset-inline-start var(--duration-base) var(--ease-out),
		width var(--duration-quick) var(--ease-out),
		background var(--duration-base);
}
[aria-checked='true'] .ui-toggle__track {
	background: var(--text-primary);
}
[aria-checked='true'] .ui-toggle__knob {
	inset-inline-start: 28px;
	background: var(--surface-sheet);
}
/* The knob stretches under the finger, towards where it will go */
.ui-toggle:active .ui-toggle__knob {
	width: 30px;
}
[aria-checked='true']:active .ui-toggle__knob {
	inset-inline-start: 22px;
}
</style>
