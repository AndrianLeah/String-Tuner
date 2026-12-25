/** The three ways to show the pitch as pictures of a few lamps, for Settings. They never stop. */
import type { LampLayout } from './paint'
import type { PanelView } from './scenes'

export const MINI: LampLayout = {
	cols: 33,
	rows: 14,
	width: 102,
	height: 44,
	pitch: 3,
	left: 3,
	top: 2.5,
	small: 2.1,
	large: 2.6,
}

type Lamp = (col: number, row: number, light?: number) => void

/** Swings, less and less, onto the middle between its marks; then something moves it again */
function needle(lamp: Lamp, seconds: number) {
	const swing = Math.sin(seconds * 1.3) * Math.exp(-((seconds * 0.4) % 1) * 2) * 8
	for (let row = 3; row < 11; row++) lamp(16 + Math.round(swing), row)
	for (const col of [9, 12, 20, 23]) for (const row of [6, 7]) lamp(col, row, 0.7)
}

/** Three rows of stripes that go by, each twice as fine as the one above */
function strobe(lamp: Lamp, seconds: number) {
	const gone = Math.floor(seconds * 2.5)
	for (const [row, stripe] of [
		[3, 8],
		[6, 4],
		[9, 2],
	]) {
		for (let col = 5; col < 28; col++) {
			if ((col + gone) % stripe >= stripe / 2) continue
			lamp(col, row)
			lamp(col, row + 1)
		}
	}
}

/** A pitch that comes to its place and stays there, drawn from the left */
function graph(lamp: Lamp, seconds: number, still: boolean) {
	const drawn = still ? 1 : Math.min(1, (seconds % 4) / 2.2)
	for (let col = 5; col < 29; col += 2) lamp(col, 10, 0.5)
	for (let i = 0; i <= drawn * 22; i++) {
		lamp(5 + i, Math.round(9 - 6 * Math.exp(-i / 6) * Math.cos(i / 9)))
	}
}

const PICTURES = { needle, strobe, graph } satisfies Record<PanelView, unknown>

export function drawMini(lamp: Lamp, view: PanelView, now: number, still: boolean): void {
	PICTURES[view](lamp, still ? 0 : now / 1000, still)
}
