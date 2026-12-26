/**
 * Lamps on a canvas of the page: the panel, the keys, the small pictures. A frame is asked for only
 * when the picture needs one, and never while nobody can see it: the page hidden, the canvas
 * scrolled away or under a sheet. The colours are the design tokens, read again when the theme
 * changes.
 */
import { onBeforeUnmount, onMounted, watch, type Ref } from 'vue'
import { useTheme } from '../composables/useTheme'
import { isUnderModal } from '../ui/modal'
import type { LampField } from './field'
import { createPainter, readColour, type LampLayout, type LampLook, type Painter } from './paint'

export interface LampColours {
	/** Lamps that are off; without it only the lit ones are seen */
	unlit?: string
	ink: string
	/** The light around the lit lamps: ink, off, ok */
	glow?: readonly [string, string, string]
}

/**
 * When the next picture is due: as soon as the screen can (0), after so many ms, or only when
 * something new happens (null)
 */
export type NextPicture = number | null

export interface LampCanvas {
	field: LampField
	layout: LampLayout
	/** The names of the tokens to draw with; what it reads can change */
	colours: () => LampColours
	/** The picture at `now`, into the field */
	frame: (now: number, still: boolean) => NextPicture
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
	let waiting: ReturnType<typeof setTimeout> | undefined
	let resized: ResizeObserver | null = null
	let watched: IntersectionObserver | null = null
	let isOnScreen = true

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

	const isCovered = () => canvas.value !== null && isUnderModal(canvas.value)

	/** One picture, even under a sheet: around it there may be some of the canvas to see */
	function drawOnce() {
		clearTimeout(waiting)
		if (asked !== null || !painter || !isOnScreen || document.visibilityState === 'hidden') return
		asked = requestAnimationFrame(draw)
	}

	/** Draw from now on, for as long as something moves */
	function wake() {
		if (!isCovered()) drawOnce()
	}

	function draw(now: number) {
		asked = null
		const next = frame(now, reduced.matches)
		if (look) painter?.paint(field.light, look)
		if (next === 0) wake()
		else if (next !== null) waiting = setTimeout(wake, next)
	}

	function sleep() {
		clearTimeout(waiting)
		if (asked !== null) cancelAnimationFrame(asked)
		asked = null
	}

	function onVisibility() {
		if (document.visibilityState === 'hidden') sleep()
		else wake()
	}

	watch(isCovered, (covered) => (covered ? sleep() : wake()), { flush: 'post' })

	// The new theme's colours are on the page only after it has been applied
	watch(
		[isDark, colours],
		() => {
			readLook()
			drawOnce()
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
			resized = new ResizeObserver(drawOnce)
			resized.observe(canvas.value)
		}
		if (typeof IntersectionObserver !== 'undefined') {
			watched = new IntersectionObserver((seen) => {
				isOnScreen = seen[seen.length - 1].isIntersecting
				if (isOnScreen) wake()
				else sleep()
			})
			watched.observe(canvas.value)
		}
		drawOnce()
	})

	onBeforeUnmount(() => {
		sleep()
		painter = null
		resized?.disconnect()
		watched?.disconnect()
		document.removeEventListener('visibilitychange', onVisibility)
		reduced.removeEventListener('change', wake)
	})

	return { wake }
}
