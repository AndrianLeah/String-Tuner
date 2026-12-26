import { describe, expect, it } from 'vitest'
import { LampField } from './field'

const lit = (light = 1) => {
	const field = new LampField(3, 2)
	field.begin()
	field.put(1, 1, 1, light)
	return field
}
const AT = (1 * 3 + 1) * 3 + 1 // column 1, row 1, tone 1

describe('lamps have a little inertia', () => {
	it('light in 40 ms', () => {
		const field = lit()
		field.step(20, false)
		expect(field.light[AT]).toBeLessThan(0.95)
		field.step(20, false)
		expect(field.light[AT]).toBeGreaterThan(0.95)
	})

	it('and fade in 160', () => {
		const field = lit()
		field.step(1000, false)
		field.begin()
		field.step(80, false)
		expect(field.light[AT]).toBeGreaterThan(0.05)
		field.step(80, false)
		expect(field.light[AT]).toBeLessThan(0.05)
	})

	it('with movement reduced they change at once', () => {
		const field = lit(0.6)
		field.step(16, true)
		expect(field.light[AT]).toBeCloseTo(0.6)
		field.begin()
		field.step(16, true)
		expect(field.light[AT]).toBe(0)
	})

	it('step says when nothing changes any more', () => {
		const field = lit()
		expect(field.step(16, false)).toBe(true)
		for (let i = 0; i < 20; i++) field.step(16, false)
		expect(field.step(16, false)).toBe(false)
	})
})

describe('putting light', () => {
	it('the brighter one wins, never over 1; outside the panel nothing happens', () => {
		const field = new LampField(3, 2)
		field.begin()
		field.put(0, 0, 0, 0.4)
		field.put(0, 0, 2, 0.9)
		field.put(0, 0, 1, 0.5)
		field.put(2, 0, 0, 7)
		field.put(-1, 0, 0, 1)
		field.put(3, 0, 0, 1)
		field.put(0, 2, 0, 1)
		field.step(16, true)
		expect([...field.light].map((v) => Math.round(v * 10) / 10)).toEqual([
			...[0, 0, 0.9],
			...[0, 0, 0],
			...[1, 0, 0],
			...Array(9).fill(0),
		])
	})

	it('a snapshot does not change with the panel', () => {
		const field = lit()
		const before = field.snapshot()
		field.begin()
		expect(before.light[4]).toBe(1)
		expect(before.tone[4]).toBe(1)
	})
})
