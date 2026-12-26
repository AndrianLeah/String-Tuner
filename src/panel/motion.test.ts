import { describe, expect, it } from 'vitest'
import { LampField } from './field'
import { changeScene, createPanelMotion } from './motion'
import { COLS, INITIAL_STATE, ROWS, type PanelState, type Tone } from './scenes'

const state = (over: Partial<PanelState>): PanelState => ({ ...INITIAL_STATE, ...over })
const A2 = state({ scene: 'tune', note: 'A', octave: 2, cents: -20 })
const D3 = state({ scene: 'tune', note: 'D', octave: 3, cents: 10 })

/** A panel, its clock in the test's hands */
function panel({ still = false } = {}) {
	const field = new LampField(COLS, ROWS)
	const motion = createPanelMotion(field)
	let now = 0
	return {
		motion,
		show: (next: PanelState) => motion.show(next, now),
		tap: (col: number, row: number) => motion.tap({ col, row }, now),
		/** Let `ms` pass, 16 at a time; whether there is more to come */
		run(ms: number) {
			let more = false
			for (const end = now + ms; now < end; ) more = motion.frame((now += 16), still) !== null
			return more
		},
		light: (col: number, row: number, tone: Tone) => field.light[(row * COLS + col) * 3 + tone],
		/** How much light of one colour there is, in all or in some rows */
		total(tone: Tone, from = 0, to = ROWS) {
			let sum = 0
			for (let i = from * COLS; i < to * COLS; i++) sum += field.light[i * 3 + tone]
			return sum
		},
		copy: () => field.light.slice(),
	}
}

describe('a change of picture is a front that crosses the lamps', () => {
	it('what the front has not reached is still the old picture, whatever the new one says', () => {
		const field = new LampField(1, 11)
		field.begin()
		for (let row = 0; row < 11; row++) field.put(0, row, 1, 1)
		const before = field.snapshot()
		field.begin()
		for (let row = 0; row < 11; row++) field.put(0, row, 2, 1)
		changeScene(field, before, 'up', 0.5, 0)
		field.step(16, true)
		const tones = Array.from({ length: 11 }, (_, r) =>
			field.light[r * 3 + 2] === 1 ? 'new' : 'old',
		)
		expect(tones[0]).toBe('old')
		expect(tones[10]).toBe('new')
		expect(tones.lastIndexOf('old')).toBeLessThan(tones.indexOf('new'))
	})

	it('a new note lights from the bottom, in about a quarter of a second', () => {
		const p = panel()
		p.show(A2)
		p.run(1000)
		p.show(D3)
		p.run(100)
		const early = p.copy()
		p.run(1000)
		const late = p.copy()
		const same = (row: number) =>
			early
				.slice(row * COLS * 3, (row + 1) * COLS * 3)
				.every((v, i) => Math.abs(v - late[row * COLS * 3 + i]) < 0.2)
		expect(same(3)).toBe(false) // the top has not changed yet
	})

	it('Start lights the panel from the button, below it', () => {
		const p = panel()
		p.show(INITIAL_STATE)
		p.run(500)
		p.show(state({ scene: 'level' }))
		p.run(130)
		expect(p.light(18, BAND, 0)).toBeCloseTo(0.35, 1) // the brackets, near the button: there already
		expect(p.light(12, 4, 0)).toBeGreaterThan(0.9) // the fork, far away: not gone yet
		p.run(600)
		expect(p.light(12, 4, 0)).toBeLessThan(0.05)
	})

	it('Stop closes the picture to a line, then lights the fork', () => {
		const p = panel()
		p.show(A2)
		p.run(1000)
		p.show(INITIAL_STATE)
		p.run(190)
		const inLine = p.light(18, 22, 0)
		expect(inLine).toBeGreaterThan(0.5)
		expect(p.light(12, 4, 0)).toBeLessThan(0.3)
		p.run(1000)
		expect(p.light(12, 4, 0)).toBeGreaterThan(0.9)
	})

	it('with movement reduced, one frame gives the new picture and there is no front', () => {
		const p = panel({ still: true })
		p.show(A2)
		p.run(16)
		p.show(D3)
		p.run(16)
		const once = p.copy()
		p.run(1000)
		expect(p.copy()).toEqual(once)
	})
})

const BAND = 39

describe('what is said by moving', () => {
	it('confirmed: one green wave crosses the panel', () => {
		const p = panel()
		p.show({ ...A2, cents: 0, inTune: true, hold: 0.9 })
		p.run(1000)
		p.show({ ...A2, cents: 0, inTune: true, hold: 1 })
		p.run(16)
		const before = p.total(2, 0, 2) // above the note: dark but for the wave
		let most = 0
		for (let i = 0; i < 50; i++) {
			p.run(16)
			most = Math.max(most, p.total(2, 0, 2))
		}
		expect(before).toBeLessThan(0.5)
		expect(most).toBeGreaterThan(3)
		p.run(800)
		expect(p.total(2, 0, 2)).toBeLessThan(0.1)
	})

	it('a tap at rest sends a ripple from the finger', () => {
		const p = panel()
		p.show(INITIAL_STATE)
		p.run(500)
		const corner = () => p.light(2, 47, 0)
		expect(corner()).toBeLessThan(0.05)
		p.tap(2, 44)
		let most = 0
		for (let i = 0; i < 20; i++) {
			p.run(16)
			most = Math.max(most, corner())
		}
		expect(most).toBeGreaterThan(0.2)
	})

	it('trying the microphone again in vain shakes the picture instead of drawing it again', () => {
		const p = panel()
		p.show(state({ scene: 'blocked' }))
		p.run(1000)
		const steady = p.copy()
		p.show(state({ scene: 'asking' }))
		p.run(32)
		p.show(state({ scene: 'blocked' }))
		p.run(64)
		expect(p.copy()).not.toEqual(steady)
		p.run(1500)
		expect(p.copy()).toEqual(steady)
	})
})

describe('at rest the light swells slowly', () => {
	it('no step of it can be seen, and in between nothing is asked for', () => {
		const field = new LampField(COLS, ROWS)
		const motion = createPanelMotion(field)
		motion.show(INITIAL_STATE, 0)
		let [now, pictures, longest, step, brightest] = [0, 0, 0, 0, 0]
		let before = field.light.slice()
		while (now < 12_000) {
			const next = motion.frame(now, false)
			expect(next).not.toBeNull()
			if (now > 1000) {
				pictures++
				longest = Math.max(longest, next ?? 0)
				field.light.forEach((light, i) => {
					step = Math.max(step, Math.abs(light - before[i]))
					brightest = Math.max(brightest, light)
				})
			}
			before = field.light.slice()
			// A phone's screen shows it at its next refresh
			now = Math.ceil((now + (next || 1)) / (1000 / 60)) * (1000 / 60)
		}
		expect(brightest).toBeGreaterThan(0.95)
		expect(step).toBeLessThan(0.1)
		expect(longest).toBeGreaterThan(1000)
		expect(pictures / 11).toBeLessThan(15)
	})
})

describe('no work for nothing', () => {
	it.each([
		['all in tune', state({ scene: 'done' })],
		['no microphone', state({ scene: 'blocked' })],
		['locked, not plucked', { ...A2, cents: null }],
		['confirmed and held', { ...A2, cents: 0, inTune: true, hold: 1 }],
		['the graph', { ...A2, view: 'graph', trace: [1, 2, 3] } as PanelState],
	])('%s: no more frames once it is drawn', (_name, next) => {
		const p = panel()
		p.show(INITIAL_STATE)
		p.run(200)
		p.show(next)
		expect(p.run(100)).toBe(true)
		expect(p.run(2500)).toBe(false)
	})

	it.each([
		['at rest', INITIAL_STATE],
		['off pitch', A2],
		['listening', state({ scene: 'level', level: 0.3 })],
		['playing a note', { ...A2, scene: 'tone' } as PanelState],
		['the strobe', { ...A2, view: 'strobe' } as PanelState],
	])('%s it goes on, unless movement is reduced', (_name, next) => {
		const p = panel()
		p.show(next)
		expect(p.run(3000)).toBe(true)
		const reduced = panel({ still: true })
		reduced.show(next)
		reduced.run(16)
		expect(reduced.run(16)).toBe(false)
	})
})
