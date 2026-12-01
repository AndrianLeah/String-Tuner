<script setup lang="ts">
import { computed, ref } from 'vue'
import UiIcon from './UiIcon.vue'

/**
 * A number stepped between two bounds: − and + on either side of the value, in the grey track of
 * the segmented control. It is a spin button: the arrow keys step it, Home and End go to the
 * bounds. The buttons are for pointers and stay out of the Tab order; a tap hands focus to the
 * value, so a button dimmed at a bound never holds it.
 */
const props = withDefaults(
	defineProps<{
		/** Accessible name of the value */
		label: string
		min: number
		max: number
		step?: number
		/** The value as shown and read out, e.g. "A4 = 440 Hz" (default: the number) */
		valueText?: string
		/** Accessible names of the − and + buttons */
		decrementLabel: string
		incrementLabel: string
	}>(),
	{ step: 1, valueText: undefined },
)
const model = defineModel<number>({ required: true })

const field = ref<HTMLElement | null>(null)
const atMin = computed(() => model.value <= props.min)
const atMax = computed(() => model.value >= props.max)

function set(value: number) {
	const next = Math.min(props.max, Math.max(props.min, value))
	if (next !== model.value) model.value = next
}

function stepBy(direction: 1 | -1) {
	set(model.value + direction * props.step)
	field.value?.focus()
}

function onKeydown(event: KeyboardEvent) {
	const targets: Record<string, number | undefined> = {
		ArrowUp: model.value + props.step,
		ArrowRight: model.value + props.step,
		ArrowDown: model.value - props.step,
		ArrowLeft: model.value - props.step,
		Home: props.min,
		End: props.max,
	}
	const next = targets[event.key]
	if (next === undefined) return
	event.preventDefault()
	set(next)
}
</script>

<template>
	<div class="ui-stepper">
		<button
			type="button"
			class="ui-stepper__button ui-pressable"
			tabindex="-1"
			:aria-label="decrementLabel"
			:title="decrementLabel"
			:disabled="atMin"
			@click="stepBy(-1)"
		>
			<UiIcon name="minus" :size="20" />
		</button>
		<div
			ref="field"
			class="ui-stepper__value"
			role="spinbutton"
			tabindex="0"
			:aria-label="label"
			:aria-valuenow="model"
			:aria-valuemin="min"
			:aria-valuemax="max"
			:aria-valuetext="valueText"
			@keydown="onKeydown"
		>
			{{ valueText ?? model }}
		</div>
		<button
			type="button"
			class="ui-stepper__button ui-pressable"
			tabindex="-1"
			:aria-label="incrementLabel"
			:title="incrementLabel"
			:disabled="atMax"
			@click="stepBy(1)"
		>
			<UiIcon name="plus" :size="20" />
		</button>
	</div>
</template>

<style scoped>
.ui-stepper {
	display: flex;
	align-items: center;
	gap: var(--space-1);
	padding: var(--space-1);
	border-radius: var(--radius-capsule);
	background: var(--fill-secondary);
}

.ui-stepper__button {
	flex: none;
	display: inline-flex;
	align-items: center;
	justify-content: center;
	width: var(--size-control-md);
	height: var(--size-control-md);
	padding: 0;
	border: none;
	border-radius: var(--radius-capsule);
	background: transparent;
	color: var(--text-secondary);
	/* Quick taps step the value instead of zooming the page */
	touch-action: manipulation;
}

.ui-stepper__value {
	flex: 1 1 0;
	min-width: 0;
	align-self: stretch;
	display: flex;
	align-items: center;
	justify-content: center;
	border-radius: var(--radius-capsule);
	color: var(--text-primary);
	font-size: var(--font-size-callout);
	font-weight: var(--font-weight-bold);
	/* The digits keep their places as the value steps */
	font-variant-numeric: tabular-nums;
	white-space: nowrap;
}
</style>
