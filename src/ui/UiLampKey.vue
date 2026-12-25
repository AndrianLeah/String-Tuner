<script setup lang="ts">
/**
 * A key you press that has a picture: a small piece of the panel, with the picture lit on it. A
 * ring crosses its lamps from the finger, and some pictures move (lampKey.ts).
 */
import { computed, ref, useTemplateRef, watch } from 'vue'
import { LampField } from '../panel/field'
import type { LampIcon } from '../panel/lampIcons'
import { useLampCanvas } from '../panel/useLampCanvas'
import { drawKey, drawRing, keyMoves, keyShape } from './lampKey'

const props = withDefaults(
	defineProps<{
		icon: LampIcon
		/** What it does, for screen readers and as a tooltip */
		label: string
		size?: 48 | 56 | 64
		/** Round, or the wider key at the end of a stepper: 56 × 48 */
		round?: boolean
		/** On or off, for a key that can be: settings open, a sound playing */
		active?: boolean
		/** Turn it to dark on light while it is on */
		invert?: boolean
	}>(),
	{ size: 48, round: true, active: undefined },
)

const [width, height] = props.round ? [props.size, props.size] : [56, 48]
const { layout, at } = keyShape(props.icon, width, height, props.round)
const field = new LampField(layout.cols, layout.rows)
/** A key that was not there before is drawn in; the others change when they are pressed */
const since = ref<number | null>(
	props.icon === 'close' || props.icon === 'stop' ? performance.now() : null,
)
let drawnAt = 0
let finger: { x: number; y: number; since: number } | null = null
const inverted = computed(() => props.invert && props.active)

const { wake } = useLampCanvas(useTemplateRef<HTMLCanvasElement>('canvas'), {
	field,
	layout,
	colours: () =>
		inverted.value ? { ink: '--text-inverse' } : { unlit: '--lamp-key', ink: '--text-primary' },
	frame(now, still) {
		const moment = { now, since: since.value, active: props.active === true, still }
		field.begin()
		drawKey(field.put, props.icon, at, moment)
		if (finger && !still && !drawRing(field.put, layout, finger, now)) finger = null
		const changing = field.step(Math.min(50, now - drawnAt), still)
		drawnAt = now
		return changing || (finger !== null && !still) || keyMoves(props.icon, moment)
	},
})

watch(
	() => props.active,
	() => {
		since.value = performance.now()
		wake()
	},
)

function onPress(event: PointerEvent) {
	const box = (event.currentTarget as HTMLElement).getBoundingClientRect()
	finger = { x: event.clientX - box.left, y: event.clientY - box.top, since: performance.now() }
	wake()
}
</script>

<template>
	<button
		type="button"
		class="ui-lamp-key"
		:class="{ 'is-round': round, 'is-inverted': inverted }"
		:style="{ width: `${width}px`, height: `${height}px` }"
		:aria-label="label"
		:title="label"
		:aria-pressed="active"
		@pointerdown="onPress"
	>
		<canvas ref="canvas" aria-hidden="true" />
	</button>
</template>

<style scoped>
.ui-lamp-key {
	flex: none;
	display: block;
	padding: 0;
	overflow: hidden;
	border: none;
	border-radius: var(--radius-segment);
	background: var(--surface-control);
	cursor: pointer;
	touch-action: manipulation;
	transition:
		background var(--duration-quick),
		opacity var(--duration-quick),
		transform var(--duration-quick) var(--ease-out);
}
.is-round {
	border-radius: var(--radius-full);
}
.is-inverted {
	background: var(--text-primary);
}
.ui-lamp-key canvas {
	display: block;
	width: 100%;
	height: 100%;
}
@media (hover: hover) {
	.ui-lamp-key:hover:not(:disabled, .is-inverted) {
		background: var(--surface-separator);
	}
}
.ui-lamp-key:active:not(:disabled) {
	transform: scale(0.95);
}
.ui-lamp-key:disabled {
	opacity: 0.4;
	cursor: default;
}
</style>
