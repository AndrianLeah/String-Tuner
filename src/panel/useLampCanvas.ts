/**
 * Lamps on a canvas of the page: the panel, the keys, the small pictures. Frames are asked for only
 * while something moves, never while the page is hidden, and the colours are the design tokens, read
 * again when the theme changes.
 */
import { onBeforeUnmount, onMounted, watch, type Ref } from 'vue'
import { useTheme } from '../composables/useTheme'
import type { LampField } from './field'
import { createPainter, readColour, type LampLayout, type LampLook, type Painter } from './paint'

export interface LampColours {
	/** Lamps that are off; without it only the lit ones are seen */
	unlit?: string
	ink: string
	/** The light around the lit lamps: ink, off, ok */
	glow?: readonly [string, string, string]
}

export interface LampCanvas {
	field: LampField
	layout: LampLayout
	/** The names of the tokens to draw with; what it reads can change */
	colours: () => LampColours
	/** The picture at `now`, into the field; whether it goes on moving */
	frame: (now: number, still: boolean) => boolean
}

export function useLampCanvas(
	canvas: Readonly<Ref<HTMLCanvasElement | null>>,
	{ field, layout, colours, frame }: LampCanvas,
) {
	const { isDark } = useTheme()
	const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
	let painter: Painter | null = null
	let look: LampLook | null = null
	let asked: number | null = null
	let resized: ResizeObserver | null = null

	function readLook() {
		if (!canvas.value) return
		const styles = getComputedStyle(canvas.value)
		const colour = (token: string) => readColour(styles, token)
		const { unlit, ink, glow } = colours()
		look = {
			unlit: unlit ? colour(unlit) : null,
			lit: [colour(ink), colour('--lamp-off'), colour('--lamp-ok')],
			glow: glow ? [colour(glow[0]), colour(glow[1]), colour(glow[2])] : null,
		}
	}

	/** Draw from now on, for as long as something moves */
	function wake() {
		if (asked !== null || !painter || document.visibilityState === 'hidden') return
		asked = requestAnimationFrame(draw)
	}

	function draw(now: number) {
		asked = null
		const moving = frame(now, reduced.matches)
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

	// The new theme's colours are on the page only after it has been applied
	watch(
		[isDark, colours],
		() => {
			readLook()
			wake()
		},
		{ flush: 'post' },
	)

	onMounted(() => {
		if (!canvas.value) return
		painter = createPainter(canvas.value, layout)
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

	return { wake }
}
