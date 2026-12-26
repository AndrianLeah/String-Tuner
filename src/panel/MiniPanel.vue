<script setup lang="ts">
/** One of the three views as a small panel. */
import { useTemplateRef } from 'vue'
import { LampField } from './field'
import { drawMini, MINI } from './miniViews'
import type { PanelView } from './scenes'
import { useLampCanvas } from './useLampCanvas'

const props = defineProps<{ view: PanelView }>()

const COLOURS = { unlit: '--lamp-unlit', ink: '--lamp-ink' }
/** Small and slow: a picture this often is enough (ms) */
const SLOW_MS = 40
const field = new LampField(MINI.cols, MINI.rows)
let drawnAt = 0

useLampCanvas(useTemplateRef<HTMLCanvasElement>('canvas'), {
	field,
	layout: MINI,
	colours: () => COLOURS,
	frame(now, still) {
		field.begin()
		drawMini((col, row, light = 1) => field.put(col, row, 0, light), props.view, now, still)
		field.step(Math.min(50, now - drawnAt), still)
		drawnAt = now
		return still ? null : SLOW_MS
	},
})
</script>

<template>
	<canvas ref="canvas" class="mini-panel" aria-hidden="true" />
</template>

<style scoped>
.mini-panel {
	display: block;
	width: 100%;
	max-width: 116px;
	aspect-ratio: 102 / 44;
	border-radius: 8px;
	background: var(--surface-panel);
}
</style>
