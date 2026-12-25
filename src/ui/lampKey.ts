/** The pictures on the lamp keys and how they move, as plain functions: UiLampKey.vue draws them. */
import { LAMP_ICONS, type LampIcon } from '../panel/lampIcons'
import type { LampLayout } from '../panel/paint'
import type { Put } from '../panel/scenes'

const PITCH = 3
/** The lamps stop this far from the edge of the key */
const MARGIN = 4
/** The corners of a key that is not round (--radius-segment) */
const CORNER = 12

export interface KeyShape {
	layout: LampLayout
	/** The first lamp of the picture */
	at: { col: number; row: number }
}

export interface KeyMoment {
	now: number
	/** When the key appeared, or `active` last changed; null if it has been like this from the start */
	since: number | null
	/** Settings open, a sound playing */
	active: boolean
	/** Reduced motion: only the beginning and the end of every movement */
	still: boolean
}

const sizeOf = (icon: LampIcon) => ({
	cols: Math.max(...LAMP_ICONS[icon].map((row) => row.length)),
	rows: LAMP_ICONS[icon].length,
})

/** The lamps of a key: a field that fills its shape, with the picture in the middle of it */
export function keyShape(icon: LampIcon, width: number, height: number, round: boolean): KeyShape {
	const picture = sizeOf(icon)
	const start = (size: number, count: number) => (size - count * PITCH + PITCH) / 2
	const at = {
		col: Math.floor(start(width, picture.cols) / PITCH),
		row: Math.floor(start(height, picture.rows) / PITCH),
	}
	const left = start(width, picture.cols) - at.col * PITCH
	const top = start(height, picture.rows) - at.row * PITCH
	const cols = Math.floor((width - left) / PITCH) + 1
	const rows = Math.floor((height - top) / PITCH) + 1
	const mask = Uint8Array.from({ length: cols * rows }, (_, i) => {
		const x = Math.abs(left + (i % cols) * PITCH - width / 2)
		const y = Math.abs(top + Math.floor(i / cols) * PITCH - height / 2)
		if (round) return Number(Math.hypot(x, y) <= width / 2 - MARGIN)
		const beyond = (from: number, size: number) => Math.max(0, from - (size / 2 - CORNER))
		return Number(Math.hypot(beyond(x, width), beyond(y, height)) <= CORNER - MARGIN)
	})
	const layout = {
		cols,
		rows,
		width,
		height,
		pitch: PITCH,
		left,
		top,
		small: 2.1,
		large: 2.6,
		mask,
	}
	return { layout, at }
}

const ease = (part: number) => 1 - (1 - Math.min(1, Math.max(0, part))) ** 3

/** How far a movement of `ms` has come: 1 when there is none */
function progress({ now, since, still }: KeyMoment, ms: number, delay = 0): number {
	return since === null || still ? 1 : ease((now - since - delay) / ms)
}

type Lamp = (x: number, y: number, light?: number) => void

function eachOf(icon: LampIcon, visit: (x: number, y: number) => void) {
	LAMP_ICONS[icon].forEach((row, y) => [...row].forEach((lamp, x) => lamp === '#' && visit(x, y)))
}

/** Drawn from its middle outwards as the key appears */
function fromTheMiddle(icon: LampIcon, far: number, away: (x: number, y: number) => number) {
	const { cols, rows } = sizeOf(icon)
	return (lamp: Lamp, moment: KeyMoment) => {
		const drawn = progress(moment, 260, 90) * far
		eachOf(icon, (x, y) => away(x - (cols - 1) / 2, y - (rows - 1) / 2) <= drawn && lamp(x, y))
	}
}

const MOVES: Partial<Record<LampIcon, (lamp: Lamp, moment: KeyMoment) => void>> = {
	settings(lamp, moment) {
		const way = progress(moment, 260)
		const slid = Math.round((moment.active ? way : moment.since === null ? 0 : 1 - way) * 3)
		for (let y = 0; y < 9; y++) for (const x of [1, 4, 7]) lamp(x, y)
		for (const [x, y] of [
			[1, 5 - slid],
			[4, 2 + slid],
			[7, 5 - slid],
		]) {
			for (const across of [-1, 0, 1]) for (const down of [0, 1]) lamp(x + across, y + down)
		}
	},
	close: fromTheMiddle('close', 4.6, Math.hypot),
	stop: fromTheMiddle('stop', 3.2, (x, y) => Math.max(Math.abs(x), Math.abs(y))),
	speaker(lamp, { now, since, active, still }) {
		const waves = active && !still ? (((now - (since ?? now)) / 180) % 4) - 1 : 2
		eachOf('speaker', (x, y) => lamp(x, y, x < 6 || waves > (x < 8 ? 0 : 1) ? 1 : 0.2))
	},
	lock(lamp, { now, since, still }) {
		const up = since !== null && !still && now - since < 90 ? 1 : 0
		eachOf('lock', (x, y) => lamp(x, y < 3 ? y - up : y))
		if (up) lamp(1, 2)
	},
}

/** Put the lit lamps of a key as they are at this moment */
export function drawKey(put: Put, icon: LampIcon, at: KeyShape['at'], moment: KeyMoment): void {
	const lamp: Lamp = (x, y, light = 1) => put(at.col + x, at.row + y, 0, light)
	const move = MOVES[icon]
	if (move) move(lamp, moment)
	else eachOf(icon, (x, y) => lamp(x, y))
}

/** Whether the picture itself is still moving; a playing speaker never stops */
export function keyMoves(icon: LampIcon, { now, since, active, still }: KeyMoment): boolean {
	if (still || since === null) return false
	return (icon === 'speaker' && active) || now - since < 360
}

/** The ring that leaves the finger: `x`, `y` in the key, `since` when it went down */
export function drawRing(
	put: Put,
	{ cols, rows, left, top, mask }: LampLayout,
	{ x, y, since }: { x: number; y: number; since: number },
	now: number,
): boolean {
	const part = (now - since) / 420
	if (part > 1) return false
	for (let i = 0; i < cols * rows; i++) {
		if (mask && !mask[i]) continue
		const away = Math.hypot(left + (i % cols) * PITCH - x, top + Math.floor(i / cols) * PITCH - y)
		const light = Math.exp(-(((away - part * 64) / 6) ** 2)) * (1 - part) * 0.75
		if (light > 0.05) put(i % cols, Math.floor(i / cols), 0, light)
	}
	return true
}
