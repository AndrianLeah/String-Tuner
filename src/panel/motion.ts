/**
 * How the lamp panel goes from one picture to the next, and what it says by moving. No canvas
 * and no Vue: a clock, the lamps (field.ts) and the pictures (scenes.ts).
 */
import type { LampField, Snapshot } from './field'
import {
	BAND,
	COLS,
	drawScene,
	INITIAL_STATE,
	INK,
	MIDDLE,
	OK,
	ROWS,
	untilSound,
	type PanelState,
	type Put,
	type Tone,
} from './scenes'
import type { NextPicture } from './useLampCanvas'

/** Where the new picture comes from: an edge it moves up, down or right from, or a lamp */
export type Front = 'up' | 'down' | 'right' | { col: number; row: number }

/** How wide the bright edge of the front is, of the whole way */
const EDGE = 0.16

/** How far (0–1) the front has to go to reach a lamp */
function distance(front: Front, col: number, row: number, cols: number, rows: number): number {
	if (front === 'up') return (rows - 1 - row) / (rows - 1)
	if (front === 'down') return row / (rows - 1)
	if (front === 'right') return col / (cols - 1)
	return Math.hypot(col - front.col, row - front.row) / 52
}

/**
 * The lamps the front has not reached go back to the picture `from`; those it is crossing light
 * up a little (`edge`, 0–1). Call after the new picture has been put.
 */
export function changeScene(
	field: LampField,
	from: Snapshot,
	front: Front,
	progress: number,
	edge = 0.5,
): void {
	const reached = progress * (1 + EDGE)
	for (let row = 0; row < field.rows; row++) {
		for (let col = 0; col < field.cols; col++) {
			const i = row * field.cols + col
			const past = reached - distance(front, col, row, field.cols, field.rows)
			if (past < 0) field.set(i, from.tone[i] as Tone, from.light[i])
			else if (past < EDGE) field.put(col, row, INK, (1 - past / EDGE) * edge)
		}
	}
}

interface Change {
	from: Snapshot
	front: Front
	start: number
	ms: number
	edge: number
}
interface Ripple {
	col: number
	row: number
	start: number
	ms: number
	/** How far it goes, how wide it is (lamps), and how bright */
	reach: number
	width: number
	light: number
	/** What of its light is left at the end */
	end: number
	tone: Tone
}

/** The Start button is this far below the panel */
const BUTTON: Front = { col: MIDDLE, row: ROWS + 6 }
/** The old picture closes to a line, then to a point; a moment of dark; then the fork */
const TO_LINE_MS = 130
const TO_POINT_MS = 300
const DARK_MS = 380
const LINE_ROW = 22
/** The fork rings, the microphone's picture shakes (ms) */
const RING_MS = 700
const SHAKE_MS = 420
/** Blocked again this soon after another try (ms): the same picture, which shakes */
const TRY_AGAIN_MS = 1000
/** The graph and the check have nothing left to draw after this (ms) */
const DRAWN_MS = 700
/** Lamps that something has crossed are quiet again after this (ms) */
const QUIET_MS = 200
/** At rest the light changes slowly: a picture this often is enough (ms) */
const SLOW_MS = 40

export interface PanelMotion {
	/** From now on this is the state to show */
	show(state: PanelState, now: number): void
	/** The panel was tapped */
	tap(at: { col: number; row: number }, now: number): void
	/** Bring the lamps to `now`; null when nothing moves until the next `show` or `tap` */
	frame(now: number, still: boolean): NextPicture
}

export function createPanelMotion(field: LampField): PanelMotion {
	let state = INITIAL_STATE
	let sceneStart = -Infinity
	let change: Change | null = null
	let closing: { from: Snapshot; start: number } | null = null
	let ripples: Ripple[] = []
	let ringing = -Infinity
	let shaking = -Infinity
	let unblocked = -Infinity
	/** When something quick last moved */
	let moved = -Infinity
	let phase = 0
	let last: number | null = null
	let first = true

	const listening = (s: PanelState) => s.scene === 'asking' || s.scene === 'level'
	const samePicture = (a: PanelState, b: PanelState) =>
		(a.scene === b.scene || (listening(a) && listening(b))) &&
		a.view === b.view &&
		a.note === b.note &&
		a.sign === b.sign &&
		a.octave === b.octave &&
		a.names === b.names

	function begin(front: Front, now: number, ms: number, edge: number) {
		change = { from: field.snapshot(), front, start: now, ms, edge }
	}

	function show(next: PanelState, now: number) {
		const before = state
		state = next
		moved = now
		if (first) {
			first = false
			sceneStart = now
			return
		}
		if (samePicture(before, next)) {
			const confirmed = next.scene === 'tune' && next.inTune && next.hold >= 1
			if (confirmed && before.hold < 1) greenWave(BAND + 4, now)
			return
		}
		if (before.scene === 'blocked') unblocked = now
		closing = null
		sceneStart = now
		if (next.scene === 'rest' && (listening(before) || before.scene === 'tune')) {
			closing = { from: field.snapshot(), start: now }
			sceneStart = now + DARK_MS
			ripples = []
			change = null
		} else if (next.scene === 'blocked' && now - unblocked < TRY_AGAIN_MS) {
			sceneStart = -Infinity
			shaking = now
			change = null
		} else if (listening(next) && (before.scene === 'rest' || before.scene === 'blocked')) {
			begin(BUTTON, now, 520, 0.8)
		} else if (next.scene === 'done') {
			begin('right', now, 300, 0)
			greenWave(26, now + 260)
		} else if (next.view !== before.view) {
			begin('right', now, 320, 0.6)
		} else {
			begin('up', now, 260, 0.35)
		}
	}

	function greenWave(row: number, start: number) {
		ripples.push({
			...{ col: MIDDLE, row, start, ms: 900, tone: OK },
			...{ reach: 62, width: 4.5, light: 1, end: 0.55 },
		})
	}

	function tap({ col, row }: { col: number; row: number }, now: number) {
		if (state.scene !== 'rest') return
		ringing = moved = now
		ripples.push({
			...{ col, row, start: now, ms: RING_MS, tone: INK },
			...{ reach: 46, width: 2.6, light: 0.7, end: 0 },
		})
	}

	/** Arrows run faster the further off it is; stripes drift with the pitch itself */
	function run(ms: number) {
		const cents = state.cents ?? 0
		if (state.scene === 'tone') phase += (ms / 1000) * 0.9
		else if (state.scene !== 'tune') phase += ms / 1000
		else if (state.view === 'strobe') phase += cents * ms * 0.00005
		else phase += (ms / 1000) * (1.4 + Math.abs(cents) / 16)
	}

	/** Does the picture itself go on moving? */
	function alive(t: number): boolean {
		if (state.scene === 'done' || state.scene === 'blocked') return t < DRAWN_MS
		if (state.scene === 'asking') return false
		if (state.scene !== 'tune') return true
		if (state.cents === null || state.view === 'graph') return false
		return state.view === 'strobe' ? Math.abs(state.cents) > 0.05 : !state.inTune
	}

	function drawClosing(from: Snapshot, t: number) {
		if (t < TO_LINE_MS) {
			const flat = 1 - (t / TO_LINE_MS) ** 2
			from.light.forEach((light, i) => {
				if (light <= 0.05) return
				const row = Math.floor(i / COLS)
				const to = Math.round(LINE_ROW + (row - LINE_ROW) * flat)
				field.put(i % COLS, to, from.tone[i] as Tone, light)
			})
		} else if (t < TO_POINT_MS) {
			const left = (1 - (t - TO_LINE_MS) / (TO_POINT_MS - TO_LINE_MS)) ** 3
			const half = Math.round(18 * left)
			for (let col = -half; col <= half; col++) field.put(MIDDLE + col, LINE_ROW, INK, 1)
		}
	}

	function drawRipple(ripple: Ripple, now: number) {
		const way = (now - ripple.start) / ripple.ms
		if (way < 0) return
		const strength = ripple.light * (1 - way * (1 - ripple.end))
		for (let row = 0; row < ROWS; row++) {
			for (let col = 0; col < COLS; col++) {
				const away = Math.hypot(col - ripple.col, row - ripple.row) - way * ripple.reach
				const light = Math.exp(-((away / ripple.width) ** 2)) * strength
				if (light > 0.05) field.put(col, row, ripple.tone, light)
			}
		}
	}

	/** The picture's own put, or one that trembles: the fork's prongs, the whole microphone */
	function trembling(now: number): Put {
		const rung = now - ringing
		if (state.scene === 'rest' && rung < RING_MS) {
			const swing = Math.round(Math.sin(rung / 28) * (1 - rung / RING_MS))
			return (col, row, tone, light) => {
				const prong = row < 20 && Math.abs(col - MIDDLE) <= 7
				field.put(prong ? col + swing * (col < MIDDLE ? -1 : 1) : col, row, tone, light)
			}
		}
		const shaken = now - shaking
		if (state.scene === 'blocked' && shaken < SHAKE_MS) {
			const swing = Math.round(Math.sin(shaken / 33) * 2 * (1 - shaken / SHAKE_MS))
			return (col, row, tone, light) => field.put(col + swing, row, tone, light)
		}
		return field.put
	}

	function frame(now: number, still: boolean): NextPicture {
		const ms = last === null ? 16 : Math.min(50, now - last)
		last = now
		field.begin()
		if (still) {
			change = closing = null
			ripples = []
			sceneStart = -Infinity
			drawScene(state, { t: Infinity, phase: 0 }, field.put)
			return field.step(ms, true) ? 0 : null
		}
		run(ms)
		if (closing && now - closing.start >= DARK_MS) {
			closing = null
			begin('up', now, 420, 0.5)
		}
		if (closing) {
			drawClosing(closing.from, now - closing.start)
		} else {
			drawScene(state, { t: now - sceneStart, phase }, trembling(now))
			ripples = ripples.filter((ripple) => now - ripple.start < ripple.ms)
			for (const ripple of ripples) drawRipple(ripple, now)
		}
		if (change) {
			const progress = (now - change.start) / change.ms
			if (progress >= 1) change = null
			else changeScene(field, change.from, change.front, progress, change.edge)
		}
		const changing = field.step(ms, false)
		const moving = change !== null || closing !== null || ripples.length > 0
		if (moving || now - shaking < SHAKE_MS) moved = now
		if (state.scene === 'rest' && now - moved > QUIET_MS) {
			return Math.max(SLOW_MS, changing ? 0 : untilSound(now - sceneStart))
		}
		return changing || moved === now || alive(now - sceneStart) ? 0 : null
	}

	return { show, tap, frame }
}
