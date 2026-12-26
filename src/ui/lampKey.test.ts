import { describe, expect, it } from 'vitest'
import { LAMP_ICONS, type LampIcon } from '../panel/lampIcons'
import { drawKey, keyShape, type KeyMoment } from './lampKey'

const STILL: KeyMoment = { now: 10_000, since: null, active: false, still: false }

/** The picture of a key as text, only its own square */
function picture(icon: LampIcon, moment: Partial<KeyMoment> = {}, size = 48) {
	const { layout, at } = keyShape(icon, size, size, true)
	const rows = LAMP_ICONS[icon].map((row) => [...row].map(() => '.'))
	const outside: string[] = []
	drawKey(
		(col, row, _tone, light) => {
			const [x, y] = [col - at.col, row - at.row]
			if (light < 0.5) return
			if (rows[y]?.[x] === undefined) outside.push(`${x},${y}`)
			else rows[y][x] = '#'
		},
		icon,
		at,
		{ ...STILL, ...moment },
	)
	expect(outside).toEqual([])
	expect(at.col).toBeGreaterThan(0)
	expect(at.col + rows[0].length).toBeLessThan(layout.cols)
	return rows.map((row) => row.join(''))
}

describe('a key at rest', () => {
	it.each(Object.keys(LAMP_ICONS) as LampIcon[])('shows its picture: %s', (icon) => {
		if (icon === 'needle' || icon === 'strobe' || icon === 'graph') return
		expect(picture(icon)).toEqual(LAMP_ICONS[icon])
	})

	it('has lamps all around the picture, inside its own shape', () => {
		const { layout } = keyShape('settings', 56, 56, true)
		const lamps = [...(layout.mask ?? [])].filter(Boolean).length
		expect(lamps).toBeGreaterThan(180)
		expect(lamps).toBeLessThan(layout.cols * layout.rows)
		const middle = layout.left + ((layout.cols - 1) / 2) * layout.pitch
		expect(Math.abs(middle - 28)).toBeLessThan(layout.pitch)
	})
})

describe('movements', () => {
	const lit = (rows: string[]) => rows.join('').split('#').length - 1

	it('close and stop are drawn from their centre', () => {
		for (const icon of ['close', 'stop'] as const) {
			const early = lit(picture(icon, { now: 1180, since: 1000 }))
			expect(lit(picture(icon, { now: 1010, since: 1000 })), icon).toBeLessThanOrEqual(1)
			expect(early).toBeGreaterThan(0)
			expect(early).toBeLessThan(lit([...LAMP_ICONS[icon]]))
			expect(picture(icon, { now: 1500, since: 1000 })).toEqual(LAMP_ICONS[icon])
		}
	})

	it('the faders of the settings slide while they are open, and back', () => {
		const open = picture('settings', { now: 2000, since: 1000, active: true })
		expect(open).not.toEqual(LAMP_ICONS.settings)
		expect(lit(open)).toBe(lit([...LAMP_ICONS.settings]))
		expect(picture('settings', { now: 2000, since: 1000 })).toEqual(LAMP_ICONS.settings)
	})

	it('the waves of the speaker leave one after the other while it plays', () => {
		const at = (ms: number) =>
			lit(picture('speaker', { now: 1000 + ms, since: 1000, active: true }))
		expect(at(10)).toBeLessThan(at(250))
		expect(at(250)).toBeLessThan(at(450))
	})

	it('the shackle of the lock comes down', () => {
		expect(picture('lock', { now: 1200, since: 1000 })).toEqual(LAMP_ICONS.lock)
	})

	it('nothing moves with reduced motion', () => {
		const reduced = { now: 1010, since: 1000, still: true }
		expect(picture('close', reduced)).toEqual(LAMP_ICONS.close)
		expect(picture('speaker', { ...reduced, active: true })).toEqual(LAMP_ICONS.speaker)
	})
})
