<script setup lang="ts">
/** A picture in lamps that moves (lampKey.ts): the face of a key, or a sign above a string. */
import { computed, ref, useTemplateRef, watch } from 'vue'
import { LampField } from '../panel/field'
import type { LampIcon } from '../panel/lampIcons'
import { useLampCanvas } from '../panel/useLampCanvas'
import { drawKey, drawRing, keyMoves, keyShape } from './lampKey'

const props = withDefaults(
	defineProps<{
		icon: LampIcon
		width: number
		height: number
		round?: boolean
		/** Settings open, a sound playing */
		active?: boolean
		/** Which lamps can be seen: all of them, or only the lit ones, on dark or on light */
		look?: 'key' | 'bare' | 'inverse'
		/** Move the picture in when it appears */
		enters?: boolean
	}>(),
	{ look: 'key' },
)

const { layout, at } = keyShape(props.icon, props.width, props.height, props.round)
const field = new LampField(layout.cols, layout.rows)
const since = ref<number | null>(props.enters ? performance.now() : null)
let drawnAt = 0
let finger: { x: number; y: number; since: number } | null = null
const COLOURS = {
	key: { unlit: '--lamp-key', ink: '--text-primary' },
	bare: { ink: '--text-primary' },
	inverse: { ink: '--text-inverse' },
}
const colours = computed(() => COLOURS[props.look])

const { wake } = useLampCanvas(useTemplateRef<HTMLCanvasElement>('canvas'), {
	field,
	layout,
	colours: () => colours.value,
	frame(now, still) {
		const moment = { now, since: since.value, active: props.active, still }
		field.begin()
		drawKey(field.put, props.icon, at, moment)
		if (finger && !still && !drawRing(field.put, layout, finger, now)) finger = null
		const changing = field.step(Math.min(50, now - drawnAt), still)
		drawnAt = now
		return changing || (finger !== null && !still) || keyMoves(props.icon, moment) ? 0 : null
	},
})

watch(
	() => props.active,
	() => {
		since.value = performance.now()
		wake()
	},
)

defineExpose({
	/** A ring leaves from where the finger is */
	press(event: PointerEvent) {
		const box = (event.currentTarget as HTMLElement).getBoundingClientRect()
		finger = { x: event.clientX - box.left, y: event.clientY - box.top, since: performance.now() }
		wake()
	},
})
</script>

<template>
	<canvas ref="canvas" aria-hidden="true" :style="{ width: `${width}px`, height: `${height}px` }" />
</template>

<style scoped>
canvas {
	display: block;
}
</style>
