/**
 * The lamp panel's pictures: which lamp is lit, in which colour and how bright, for each state
 * of the tuner. No canvas and no Vue. The drawing's own logic (mockup/build/panel.py), checked
 * lamp for lamp by scenes.test.ts.
 */
import { SOLFEGE, type NoteNames } from '../data/tunings'
import {
	BAR,
	CHECK,
	DIGITS,
	FLAT,
	FORK,
	LETTERS,
	MICROPHONE,
	SHARP,
	SMALL_LETTERS,
	spell,
	widthOf,
	type Lamps,
	type Letter,
} from './glyphs'

export const COLS = 37
export const ROWS = 50

/** The lamps' colours: white for what is plain, orange for off pitch, green for in tune */
export const INK = 0
export const OFF = 1
export const OK = 2
export type Tone = typeof INK | typeof OFF | typeof OK

/** Light a lamp (0–1). Of two on the same lamp, the brighter one wins */
export type Put = (col: number, row: number, tone: Tone, light: number) => void

export type PanelView = 'needle' | 'strobe' | 'graph'

export interface PanelState {
	/**
	 * rest: nothing on · asking: waiting for the microphone · level: listening, nothing plucked ·
	 * tune: a string · tone: the app plays it · done: all in tune · blocked: no microphone
	 */
	scene: 'rest' | 'asking' | 'level' | 'tune' | 'tone' | 'done' | 'blocked'
	/** A to G, without its sign */
	note: string | null
	sign: '♯' | '♭' | null
	octave: number | null
	names: NoteNames
	/** From the string being tuned; null before the first reading */
	cents: number | null
	inTune: boolean
	/** 0–1: how long it has been in tune, of the time it takes to confirm */
	hold: number
	/** 0–1: how clear the sound is; the needle dims with it */
	clarity: number
	/** 0–1: how loud the sound is */
	level: number
	view: PanelView
	/** The last readings in cents, oldest first, for the graph */
	trace: readonly number[]
	/** Within this many cents the graph is green */
	tolerance: number
}

export const INITIAL_STATE: PanelState = {
	scene: 'rest',
	note: null,
	sign: null,
	octave: null,
	names: 'letters',
	cents: null,
	inTune: false,
	hold: 0,
	clarity: 1,
	level: 0,
	view: 'needle',
	trace: [],
	tolerance: 3,
}

export interface Clock {
	/** ms since this picture began: what is drawn on its way in is complete at Infinity */
	t: number
	/** Drives what runs on: arrows, stripes, waves */
	phase: number
}

/** The middle column, where the pitch has to arrive */
export const MIDDLE = 18
const TOP = 2
const NOTE_HEIGHT = 33
/** The first row of the pitch bar, 9 rows tall */
export const BAND = TOP + NOTE_HEIGHT + 4
/** The octave is dimmer than the note */
const OCTAVE_LIGHT = 0.55
/** The graph's middle line, and how far it goes on either side of it (rows) */
const GRAPH_LINE = 34
const GRAPH_REACH = 13
export const TRACE_LENGTH = 31

/** Names keep to the first 28 columns; the sign and the octave come after */
const NAME_WIDTH = 28

const clamp = (value: number, low = 0, high = 1) => Math.max(low, Math.min(high, value))

/** Where a pitch stands on the bar, −1 to 1: finer near the middle, all of ±50 cents in sight */
export const curve = (cents: number): number =>
	Math.sign(cents) * Math.min(1, Math.abs(cents) / 50) ** 0.8

export function drawScene(state: PanelState, clock: Clock, put: Put): void {
	switch (state.scene) {
		case 'rest':
			return drawRest(clock.t, put)
		case 'asking':
			return drawLevel(0, clock.phase, put)
		case 'level':
			return drawLevel(state.level, clock.phase, put)
		case 'done':
			return drawDone(clock.t, put)
		case 'blocked':
			return drawBlocked(clock.t, put)
		case 'tone':
			drawNote(state, INK, put)
			return drawWave(clock.phase, put)
		case 'tune':
			if (state.view !== 'needle') return drawSmall(state, clock.phase, put)
			drawNote(state, state.inTune ? OK : INK, put)
			drawTarget(1, put)
			if (state.cents !== null) drawPitch(state, state.cents, clock.phase, put)
	}
}

function place(lamps: Lamps, x: number, y: number, tone: Tone, light: number, put: Put) {
	for (const [col, row] of lamps) put(col + x, row + y, tone, light)
}

/** The note, large, with its sign at the top right and the octave at the bottom right */
function drawNote({ note, sign, octave, names }: PanelState, tone: Tone, put: Put) {
	if (note === null) return
	if (names === 'solfege') {
		const name = spell(SOLFEGE[note], false)
		place(name, Math.floor((NAME_WIDTH - widthOf(name)) / 2), TOP + 2, tone, 1, put)
	} else {
		place(LETTERS[note as Letter], 8, TOP, tone, 1, put)
	}
	if (sign === '♯') place(SHARP, 30, TOP, tone, 1, put)
	if (sign === '♭') place(FLAT, 31, TOP, tone, 1, put)
	if (octave !== null) {
		place(DIGITS[octave] ?? [], 31, TOP + NOTE_HEIGHT - 10, tone, OCTAVE_LIGHT, put)
	}
}

/** White brackets where the pitch has to arrive */
function drawTarget(light: number, put: Put) {
	for (let col = MIDDLE - 1; col <= MIDDLE + 1; col++) {
		put(col, BAND, INK, light)
		put(col, BAND + 8, INK, light)
	}
}

/** The needle; in tune, green fills outwards; off pitch, arrows run to the target */
function drawPitch({ inTune, hold, clarity }: PanelState, cents: number, phase: number, put: Put) {
	const at = MIDDLE + curve(cents) * MIDDLE
	const tone = inTune ? OK : OFF
	for (let col = 0; col < COLS; col++) {
		// Two lamps wide: their brightness places it between lamps
		const needle = clamp(1.3 - Math.abs(col - at))
		if (needle > 0.04) {
			for (let row = 1; row < 8; row++) put(col, BAND + row, tone, needle * clarity)
		}
		const filled = inTune ? clamp(hold * (MIDDLE + 1) - Math.abs(col - MIDDLE) + 0.5) : 0
		if (filled > 0) for (let row = 2; row < 7; row++) put(col, BAND + row, OK, filled * 0.95)
	}
	if (!inTune) drawArrows(at, phase, put)
}

function drawArrows(needle: number, phase: number, put: Put) {
	const direction = needle < MIDDLE ? 1 : -1
	const gap = Math.abs(MIDDLE - needle) - 4
	if (gap <= 3) return
	for (let k = -1; k < 8; k++) {
		// Whole arrows only, fading in at the needle and out at the target
		const tail = (k + (phase % 1)) * 5 + 1
		const light = clamp(Math.min(tail / 1.5, (gap - tail - 0.4) / 1.5))
		if (light <= 0.05) continue
		for (let row = -2; row <= 2; row++) {
			for (const thick of [0, 1]) {
				const along = 3 + tail - Math.abs(row) + thick
				put(Math.round(needle + direction * along), BAND + 4 + row, OFF, 0.62 * light)
			}
		}
	}
}

/** The note, small, over the strobe or the graph */
function drawSmall(state: PanelState, phase: number, put: Put) {
	const { note, sign, octave, names, inTune } = state
	const tone = inTune ? OK : INK
	if (note !== null) {
		const word = names === 'solfege'
		const name = word ? spell(SOLFEGE[note], true) : SMALL_LETTERS[note as Letter]
		const left = word ? 2 : 9
		const right = left + (word ? widthOf(name) : 11)
		place(name, left, TOP, tone, 1, put)
		if (sign) place(sign === '♯' ? SHARP : FLAT, right + 1, TOP, tone, 1, put)
		if (octave !== null) {
			place(DIGITS[octave] ?? [], right + (sign ? 10 : 2), TOP + 5, tone, OCTAVE_LIGHT, put)
		}
	}
	if (state.view === 'graph') drawGraph(state, put)
	else if (state.cents !== null) drawStrobe(state, phase, put)
}

/** Three rows of stripes: still when in tune, running right when high and left when low */
function drawStrobe({ inTune, hold }: PanelState, phase: number, put: Put) {
	;[18, 9, 4.5].forEach((period, i) => {
		for (let col = 0; col < COLS; col++) {
			const wave = Math.cos(2 * Math.PI * ((col - MIDDLE) / period - phase * 2 ** i))
			const light = clamp(0.5 + 1.1 * wave)
			if (light <= 0.06) continue
			const filled = Math.abs(col - MIDDLE) <= hold * (MIDDLE + 1)
			const tone = !inTune ? OFF : filled ? OK : INK
			for (let row = 0; row < 8; row++) put(col, 20 + i * 10 + row, tone, light)
		}
	})
}

/** The last seconds: above the line is high, below is low */
function drawGraph({ trace, tolerance }: PanelState, put: Put) {
	for (let col = 0; col < COLS; col += 2) put(col, GRAPH_LINE, INK, 0.35)
	const last = trace.length - 1
	trace.forEach((cents, i) => {
		const col = COLS - 3 - (last - i)
		const y = GRAPH_LINE - curve(cents) * GRAPH_REACH
		const before = i > 0 ? GRAPH_LINE - curve(trace[i - 1]) * GRAPH_REACH : y
		const tone = Math.abs(cents) <= tolerance ? OK : OFF
		for (let row = 20; row < 48; row++) {
			const away = Math.max(Math.min(y, before) - row, row - Math.max(y, before), 0)
			const light = clamp(1.5 - away) * (0.45 + (0.55 * i) / Math.max(1, last))
			if (light > 0.06) put(col, row, tone, light)
		}
		if (i < last) return
		for (let a = -1; a <= 1; a++) {
			for (let b = -1; b <= 1; b++) put(col + a, Math.round(y) + b, tone, 1)
		}
	})
}

/** The sound round the fork: how long a beat is (ms), how often it comes, and when it is over (beats) */
const BEAT_MS = 1700
const EVERY = 1.7
const OVER = 0.95

/** At rest, how long until the sound comes again (ms); 0 while it is there */
export function untilSound(t: number): number {
	const beat = (t / BEAT_MS) % EVERY
	return beat < OVER ? 0 : (EVERY - beat) * BEAT_MS
}

/** At rest: a tuning fork, its sound coming and going */
function drawRest(t: number, put: Put) {
	place(FORK, 0, 0, INK, 1, put)
	drawTarget(0.35, put)
	const beat = Number.isFinite(t) ? (t / BEAT_MS) % EVERY : null
	;[
		{ away: 11, half: 4, light: 0.5 },
		{ away: 15, half: 7, light: 0.3 },
	].forEach(({ away, half, light }, i) => {
		const swell = beat === null ? 0 : 0.5 * Math.exp(-(((beat - 0.35 - i * 0.22) / 0.16) ** 2))
		for (let row = -half; row <= half; row++) {
			const bend = Math.abs(row) > half - 2 ? 1 : 0
			for (const side of [-1, 1]) {
				for (const thick of [0, 1]) {
					put(MIDDLE + side * (away + thick - bend), TOP + 9 + row, INK, light + swell)
				}
			}
		}
	})
}

/** Nothing plucked yet: the microphone's level, so that one sees it listens */
function drawLevel(level: number, phase: number, put: Put) {
	const middle = TOP + (NOTE_HEIGHT >> 1)
	for (let col = 0; col < COLS; col++) {
		put(col, middle, INK, 0.3)
		const away = col - MIDDLE
		if (away % 2 !== 0) continue
		const wobble =
			0.6 + 0.4 * Math.sin(col * 0.9 + phase * 2.1) * Math.cos(col * 0.37 - phase * 1.3)
		const height = level * 8 * Math.exp(-((away / 8) ** 2)) * wobble
		for (let row = -9; row <= 9; row++) {
			const light = clamp(height - Math.abs(row) + 0.6)
			if (light > 0) put(col, middle + row, INK, light)
		}
	}
	drawTarget(0.35, put)
}

/** The app is playing the note */
function drawWave(phase: number, put: Put) {
	for (let col = 0; col < COLS; col++) {
		const y = 4 + 3.4 * Math.sin(2 * Math.PI * (col / 12.3 - phase))
		for (let row = 0; row < 9; row++) {
			const light = 1.35 - Math.abs(row - y) * 0.85
			if (light > 0.1) put(col, BAND + row, INK, light)
		}
	}
}

/** The check is drawn in this long (ms) */
const CHECK_MS = 420
function drawDone(t: number, put: Put) {
	const reach = 7 + (t / CHECK_MS) * 38
	place(
		CHECK.filter(([col]) => col <= reach),
		0,
		0,
		OK,
		1,
		put,
	)
	drawTarget(1, put)
	drawPitch({ ...INITIAL_STATE, inTune: true, hold: 1 }, 0, 0, put)
}

/** The bar crosses the microphone a moment after it has appeared (ms) */
const BAR_AFTER_MS = 160
const BAR_MS = 300
function drawBlocked(t: number, put: Put) {
	place(MICROPHONE, 0, 0, INK, 1, put)
	const reach = 4 + ((t - BAR_AFTER_MS) / BAR_MS) * 35
	place(
		BAR.filter(([, row]) => row <= reach),
		0,
		0,
		OFF,
		1,
		put,
	)
}
