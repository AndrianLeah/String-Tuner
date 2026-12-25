<script setup lang="ts">
/**
 * The panel of 37 × 50 lamps. It only shows what `state` says: the words next to it say the same
 * to those who cannot see it. Frames are asked for only while something moves.
 */
import { onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue'
import { useTheme } from '../composables/useTheme'
import { LampField } from './field'
import { createPanelMotion } from './motion'
import { createPainter, readColour, type LampLayout, type LampLook, type Painter } from './paint'
import { COLS, ROWS, type PanelState } from './scenes'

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

const canvas = useTemplateRef('canvas')
const { isDark } = useTheme()
const field = new LampField(COLS, ROWS)
const motion = createPanelMotion(field)
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')

let painter: Painter | null = null
let look: LampLook | null = null
let asked: number | null = null
let resized: ResizeObserver | null = null

function readLook() {
	if (!canvas.value) return
	const styles = getComputedStyle(canvas.value)
	const colour = (token: string) => readColour(styles, token)
	look = {
		unlit: colour('--lamp-unlit'),
		lit: [colour('--lamp-ink'), colour('--lamp-off'), colour('--lamp-ok')],
		glow: [colour('--glow-ink'), colour('--glow-off'), colour('--glow-ok')],
	}
}

/** Draw from now on, for as long as something moves */
function wake() {
	if (asked !== null || !painter || document.visibilityState === 'hidden') return
	asked = requestAnimationFrame(draw)
}

function draw(now: number) {
	asked = null
	const moving = motion.frame(now, reduced.matches)
	if (look) painter?.paint(field.light, look)
	if (moving) wake()
}

function sleep() {
	if (asked !== null) cancelAnimationFrame(asked)
	asked = null
}

function onVisibility() {
	if (document.visibilityState === 'hidden') sleep()
	else wake()
}

watch(
	() => props.state,
	(state) => {
		motion.show(state, performance.now())
		wake()
	},
	{ immediate: true },
)
// The new theme's colours are on the page only after it has been applied
watch(
	isDark,
	() => {
		readLook()
		wake()
	},
	{ flush: 'post' },
)

onMounted(() => {
	if (!canvas.value) return
	painter = createPainter(canvas.value, LAYOUT)
	readLook()
	document.addEventListener('visibilitychange', onVisibility)
	reduced.addEventListener('change', wake)
	if (typeof ResizeObserver !== 'undefined') {
		resized = new ResizeObserver(wake)
		resized.observe(canvas.value)
	}
	wake()
})

onBeforeUnmount(() => {
	sleep()
	painter = null
	resized?.disconnect()
	document.removeEventListener('visibilitychange', onVisibility)
	reduced.removeEventListener('change', wake)
})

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
