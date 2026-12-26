import { expect, it } from 'vitest'
import { drawMini, MINI } from './miniViews'
import type { PanelView } from './scenes'

const VIEWS: PanelView[] = ['needle', 'strobe', 'graph']

function lit(view: PanelView, now: number, still = false) {
	const lamps: string[] = []
	drawMini((col, row) => void lamps.push(`${col},${row}`), view, now, still)
	return lamps
}

it.each(VIEWS)('%s stays inside its small panel, and moves', (view) => {
	const moments = Array.from({ length: 80 }, (_, i) => lit(view, i * 97))
	for (const lamp of moments.flat()) {
		const [col, row] = lamp.split(',').map(Number)
		expect(Number.isInteger(col) && col >= 0 && col < MINI.cols).toBe(true)
		expect(Number.isInteger(row) && row >= 0 && row < MINI.rows).toBe(true)
	}
	expect(new Set(moments.map(String)).size).toBeGreaterThan(4)
})

it.each(VIEWS)('%s stands still with reduced motion, as itself', (view) => {
	expect(lit(view, 0, true)).toEqual(lit(view, 1234, true))
	expect(lit(view, 0, true).length).toBeGreaterThan(10)
})
