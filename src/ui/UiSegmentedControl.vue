<script setup lang="ts" generic="T extends string">
import { computed, ref, watch } from 'vue'

export interface SegmentOption<V extends string = string> {
	value: V
	label: string
}

/**
 * A few options side by side, one of them chosen: a thumb slides under it, stretching on the way.
 * It behaves as a radio group: arrow keys move the choice. The `picture` slot goes over each label.
 */
const props = defineProps<{
	options: readonly SegmentOption<T>[]
	/** Accessible name of the group */
	label: string
}>()
const model = defineModel<T>({ required: true })

const buttons = ref<HTMLButtonElement[]>([])
const selectedIndex = computed(() => props.options.findIndex((o) => o.value === model.value))
/** The edge of the thumb that goes first is the one on the side of the new choice */
const forwards = ref(true)
watch(selectedIndex, (now, before) => (forwards.value = now > before))

function select(index: number) {
	const option = props.options[index]
	if (!option) return
	model.value = option.value
	buttons.value[index]?.focus()
}

function onKeydown(event: KeyboardEvent, index: number) {
	const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key]
	if (step === undefined) return
	event.preventDefault()
	const count = props.options.length
	select((index + step + count) % count)
}
</script>

<template>
	<div
		class="ui-segmented"
		:class="{
			'is-forwards': forwards,
			'has-pictures': $slots.picture,
			'is-crowded': options.length > 3,
		}"
		:style="{ '--count': options.length, '--index': selectedIndex }"
		role="radiogroup"
		:aria-label="label"
	>
		<span v-if="selectedIndex >= 0" class="ui-segmented__thumb" aria-hidden="true" />
		<button
			v-for="(option, index) in options"
			:key="option.value"
			ref="buttons"
			type="button"
			role="radio"
			class="ui-segment"
			:class="{ 'is-selected': option.value === model }"
			:aria-checked="option.value === model"
			:tabindex="option.value === model ? 0 : -1"
			@click="select(index)"
			@keydown="onKeydown($event, index)"
		>
			<slot name="picture" :option="option" />
			<span class="ui-segment__label">{{ option.label }}</span>
		</button>
	</div>
</template>

<style scoped>
.ui-segmented {
	position: relative;
	isolation: isolate;
	display: flex;
	padding: 4px;
	border-radius: var(--radius-control);
	background: var(--surface-field);
}

/* The segments share the width equally, so the thumb's edges follow from the index alone. The
   edge ahead is quicker than the one behind: the thumb stretches as it goes. */
.ui-segmented__thumb {
	--one: calc((100% - 8px) / var(--count));
	position: absolute;
	z-index: -1;
	top: 4px;
	bottom: 4px;
	left: calc(4px + var(--index) * var(--one));
	right: calc(4px + (var(--count) - 1 - var(--index)) * var(--one));
	border-radius: var(--radius-segment);
	background: var(--text-primary);
	transition:
		left 140ms var(--ease-out),
		right 260ms var(--ease-out);
}
.is-forwards .ui-segmented__thumb {
	transition:
		left 260ms var(--ease-out),
		right 140ms var(--ease-out);
}

.ui-segment {
	flex: 1 1 0;
	min-width: 0;
	min-height: 48px;
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	padding: 0 var(--space-1);
	border: none;
	border-radius: var(--radius-segment);
	background: none;
	color: var(--text-secondary);
	font: var(--type-label);
	cursor: pointer;
	transition: color var(--duration-quick);
}
.ui-segment__label {
	max-width: 100%;
	/* Two lines rather than half a word */
	line-height: 20px;
	overflow-wrap: anywhere;
	text-wrap: balance;
}
/* Four words side by side on a phone: smaller letters as the screen gets narrower */
.is-crowded .ui-segment {
	padding: 0 1px;
	font-size: min(16px, 3.9vw);
	text-size-adjust: none;
}
.has-pictures .ui-segment {
	gap: 6px;
	padding: 4px 4px 6px;
}
@media (hover: hover) {
	.ui-segment:hover {
		color: var(--text-primary);
	}
}
.ui-segment.is-selected {
	color: var(--text-inverse);
}
.ui-segment:focus-visible {
	outline-offset: -3px;
}
</style>
