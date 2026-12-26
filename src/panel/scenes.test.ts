/** The panel shows what was drawn, lamp for lamp (mockup/build/fixture.py writes the drawing). */
import { describe, expect, it } from 'vitest'
import * as glyphs from './glyphs'
import { LAMP_ICONS } from './lampIcons'
import drawings from './panel.fixture.json'
import { COLS, drawScene, INITIAL_STATE, ROWS, type PanelState, type Tone } from './scenes'

type Lit = Map<number, { tone: Tone; light: number }>

/** The lamps lit by a state, long after it began (nothing on its way in) */
function draw(state: Partial<PanelState>, phase = 0, t = Infinity): Lit {
	const lit: Lit = new Map()
	drawScene({ ...INITIAL_STATE, ...state }, { t, phase }, (col, row, tone, light) => {
		expect(col >= 0 && col < COLS && row >= 0 && row < ROWS, `${col}, ${row}`).toBe(true)
		const at = row * COLS + col
		if (light > (lit.get(at)?.light ?? 0)) lit.set(at, { tone, light: Math.min(1, light) })
	})
	return lit
}

describe('every picture is the drawing, lamp for lamp', () => {
	it.each(drawings.map((d) => [d.name, d] as const))('%s', (_name, { state, phase, lamps }) => {
		const lit = draw(state as unknown as Partial<PanelState>, phase)
		const wrong: string[] = []
		lamps.forEach((row, r) =>
			[...row].forEach((letter, c) => {
				const { tone, light } = lit.get(r * COLS + c) ?? { tone: 0, light: 0 }
				const code = letter === ' ' ? -1 : letter.charCodeAt(0) - 97
				const drawn = code < 0 ? 0 : ((code % 8) + 1) / 8
				const sameTone = code < 0 || tone === Math.floor(code / 8)
				if (!sameTone || Math.abs(light - drawn) > 1 / 8) {
					wrong.push(`${c},${r}: ${tone}/${light.toFixed(2)}, drawn '${letter}'`)
				}
			}),
		)
		expect(wrong).toEqual([])
	})
})

describe('no two can be taken for each other: at least 8 lamps differ', () => {
	const key = ([x, y]: readonly [number, number]) => `${x},${y}`
	function difference(a: glyphs.Lamps, b: glyphs.Lamps) {
		const [one, other] = [new Set(a.map(key)), new Set(b.map(key))]
		return (
			[...one].filter((k) => !other.has(k)).length + [...other].filter((k) => !one.has(k)).length
		)
	}
	const NAMES = ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si']
	const spelled = (small: boolean) =>
		NAMES.map((name) => [name, glyphs.spell(name, small)] as const)
	it.each([
		['letters', Object.entries(glyphs.LETTERS)],
		['small letters', Object.entries(glyphs.SMALL_LETTERS)],
		['digits', Object.entries(glyphs.DIGITS)],
		['Do Re Mi', spelled(false)],
		['small Do Re Mi', spelled(true)],
	] as const)('%s', (_name, all) => {
		for (const [a, one] of all) {
			for (const [b, other] of all) {
				if (a !== b) expect(difference(one, other), `${a} and ${b}`).toBeGreaterThanOrEqual(8)
			}
		}
	})
})

describe('what moves', () => {
	const count = (lit: Lit, tone: Tone) => [...lit.values()].filter((l) => l.tone === tone).length

	it('the check is drawn from its short side', () => {
		const at = (t: number) => count(draw({ scene: 'done' }, 0, t), 2)
		expect(at(100)).toBeLessThan(at(200))
		expect(at(200)).toBeLessThan(at(500))
		expect(at(500)).toBe(at(Infinity))
	})

	it('the bar is drawn across the microphone', () => {
		const at = (t: number) => count(draw({ scene: 'blocked' }, 0, t), 1)
		expect(at(100)).toBe(0)
		expect(at(300)).toBeGreaterThan(0)
		expect(at(300)).toBeLessThan(at(500))
	})

	it('the sound round the fork comes and goes', () => {
		const light = (t: number) =>
			[...draw({ scene: 'rest' }, 0, t).values()].reduce((sum, l) => sum + l.light, 0)
		expect(new Set([200, 600, 900, 1300].map((t) => light(t).toFixed(2))).size).toBeGreaterThan(2)
	})

	it('the arrows run towards the target', () => {
		const arrows = (phase: number) => {
			const lit = draw({ scene: 'tune', note: 'A', octave: 2, cents: -45 }, phase)
			const cols = [...lit]
				.filter(([at, l]) => at >= 41 * COLS && l.tone === 1)
				.map(([at]) => at % COLS)
			return cols.reduce((a, b) => a + b, 0) / cols.length
		}
		expect(arrows(0.5)).not.toBeCloseTo(arrows(0.2), 1)
	})
})

it('every icon is a whole picture: rows of the same width', () => {
	for (const [name, rows] of Object.entries(LAMP_ICONS)) {
		expect(new Set(rows.map((row) => row.length)).size, name).toBe(1)
	}
})
