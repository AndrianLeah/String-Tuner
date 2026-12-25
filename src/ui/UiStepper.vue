<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import UiLampKey from './UiLampKey.vue'

/**
 * A number stepped between two bounds: − and + at the ends of a field, the value in the middle. A
 * key held down goes on by itself, then faster. It is a spin button: the arrow keys step it, Home
 * and End go to the bounds. The keys are for pointers and stay out of the Tab order; a tap hands
 * focus to the value, so a key dimmed at a bound never holds it.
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

/** Where the value comes from as it changes, or that it cannot go further */
const moved = ref<'up' | 'down' | 'edge' | null>(null)
/** Starts the movement again even when the last one was the same */
const moves = ref(0)

function set(value: number) {
	const next = Math.min(props.max, Math.max(props.min, value))
	moved.value = next === model.value ? 'edge' : next > model.value ? 'up' : 'down'
	moves.value++
	if (next !== model.value) model.value = next
}

// ── A key held down ─────────────────────────────────────────────────────────
const HOLD_MS = 400
const REPEAT_MS = 80
const FASTER_AFTER_MS = 2000
const FASTER_MS = 20

let timer: ReturnType<typeof setTimeout> | undefined
/** The finger has already stepped the value: the click that ends it is not one more step */
let held = false

function press(direction: 1 | -1, event: PointerEvent) {
	letGo()
	held = false
	if (event.button !== 0) return
	const since = Date.now()
	const again = () => {
		held = true
		set(model.value + direction * props.step)
		const fast = Date.now() - since > FASTER_AFTER_MS
		timer = setTimeout(again, fast ? FASTER_MS : REPEAT_MS)
	}
	timer = setTimeout(again, HOLD_MS)
}

function letGo() {
	clearTimeout(timer)
}

function tap(direction: 1 | -1) {
	letGo()
	if (!held) set(model.value + direction * props.step)
	held = false
	field.value?.focus()
}

watch([atMin, atMax], ([min, max]) => (min || max) && letGo())
onBeforeUnmount(letGo)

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
		<UiLampKey
			icon="minus"
			:label="decrementLabel"
			:round="false"
			tabindex="-1"
			:disabled="atMin"
			@pointerdown="press(-1, $event)"
			@pointerup="letGo"
			@pointerleave="letGo"
			@pointercancel="letGo"
			@contextmenu.prevent
			@click="tap(-1)"
		/>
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
			<span :key="moves" :class="moved && `is-${moved}`">{{ valueText ?? model }}</span>
		</div>
		<UiLampKey
			icon="plus"
			:label="incrementLabel"
			:round="false"
			tabindex="-1"
			:disabled="atMax"
			@pointerdown="press(1, $event)"
			@pointerup="letGo"
			@pointerleave="letGo"
			@pointercancel="letGo"
			@contextmenu.prevent
			@click="tap(1)"
		/>
	</div>
</template>

<style scoped>
.ui-stepper {
	display: flex;
	align-items: center;
	height: var(--size-control);
	padding: 4px;
	border-radius: var(--radius-control);
	background: var(--surface-field);
}

.ui-stepper__value {
	flex: 1 1 0;
	min-width: 0;
	align-self: stretch;
	display: flex;
	align-items: center;
	justify-content: center;
	overflow: hidden;
	border-radius: var(--radius-segment);
	color: var(--text-primary);
	font: var(--type-main);
	/* The digits keep their places as the value steps */
	font-variant-numeric: tabular-nums;
	white-space: nowrap;
}

/* The value comes in from the side of the key, and nudges at the bounds */
.is-up {
	animation: from-the-right 160ms var(--ease-out);
}
.is-down {
	animation: from-the-left 160ms var(--ease-out);
}
.is-edge {
	animation: edge 260ms linear;
}
@keyframes from-the-right {
	from {
		opacity: 0;
		transform: translateX(22px);
	}
}
@keyframes from-the-left {
	from {
		opacity: 0;
		transform: translateX(-22px);
	}
}
@keyframes edge {
	25% {
		transform: translateX(7px);
	}
	55% {
		transform: translateX(-4px);
	}
	80% {
		transform: translateX(2px);
	}
}
</style>
