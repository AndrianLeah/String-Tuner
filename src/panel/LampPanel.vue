<script setup lang="ts">
/**
 * The panel of 37 × 50 lamps. It only shows what `state` says: the words next to it say the same
 * to those who cannot see it. Frames are asked for only while something moves.
 */
import { useTemplateRef, watch } from 'vue'
import { LampField } from './field'
import { createPanelMotion } from './motion'
import type { LampLayout } from './paint'
import { COLS, ROWS, type PanelState } from './scenes'
import { useLampCanvas } from './useLampCanvas'

const props = defineProps<{ state: PanelState }>()
const emit = defineEmits<{ tap: [at: { col: number; row: number }] }>()

const LAYOUT: LampLayout = {
	cols: COLS,
	rows: ROWS,
	width: 374,
	height: 500,
	pitch: 9.6,
	left: 14.2,
	top: 14.8,
	small: 6.6,
	large: 7.8,
}

const COLOURS = {
	unlit: '--lamp-unlit',
	ink: '--lamp-ink',
	glow: ['--glow-ink', '--glow-off', '--glow-ok'],
} as const

const field = new LampField(COLS, ROWS)
const motion = createPanelMotion(field)
const { wake } = useLampCanvas(useTemplateRef<HTMLCanvasElement>('canvas'), {
	field,
	layout: LAYOUT,
	colours: () => COLOURS,
	frame: motion.frame,
})

watch(
	() => props.state,
	(state) => {
		motion.show(state, performance.now())
		wake()
	},
	{ immediate: true },
)

function onTap(event: PointerEvent) {
	const box = (event.currentTarget as HTMLElement).getBoundingClientRect()
	const lamp = (from: number, size: number, whole: number, first: number, count: number) => {
		const at = Math.round((((from / size) * whole || 0) - first) / LAYOUT.pitch)
		return Math.max(0, Math.min(count - 1, at))
	}
	const at = {
		col: lamp(event.clientX - box.left, box.width, LAYOUT.width, LAYOUT.left, COLS),
		row: lamp(event.clientY - box.top, box.height, LAYOUT.height, LAYOUT.top, ROWS),
	}
	motion.tap(at, performance.now())
	wake()
	emit('tap', at)
}
</script>

<template>
	<canvas ref="canvas" class="lamp-panel" aria-hidden="true" @pointerdown="onTap" />
</template>

<style scoped>
.lamp-panel {
	display: block;
	aspect-ratio: 374 / 500;
	border-radius: var(--radius-panel);
	background: var(--surface-panel);
	touch-action: manipulation;
}
</style>
