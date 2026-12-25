/**
 * The colours and sizes on the page are the ones of the design (mockup/build/tokens.py), and they
 * can be read: words reach 4.5:1 on what they stand on, lamps and focus rings 3:1.
 */
import { describe, expect, it } from 'vitest'
import design from '../../mockup/build/tokens.py?raw'
import css from './styles/tokens.css?raw'

type Theme = 'dark' | 'light'

/** The custom properties set by the rule that starts with `selector` */
function rule(selector: string): Record<string, string> {
	const start = css.indexOf(`\n${selector} {`)
	const body = css.slice(start, css.indexOf('\n}', start))
	return Object.fromEntries(
		[...body.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [name, value]),
	)
}
const onPage = { dark: rule(':root'), light: rule("[data-theme='light']") }

const colours = [...design.matchAll(/'([\w]+\/[\w-]+)': \('(#[0-9A-F]+)', '(#[0-9A-F]+)'\)/g)].map(
	([, name, dark, light]) => ({ name: name.replace('/', '-'), dark, light }),
)

const sizes = Object.fromEntries(
	[...design.matchAll(/'(Space|Radius|Size|Motion)': \{([^}]*)\}/g)].map(([, group, values]) => [
		group,
		Object.fromEntries([...values.matchAll(/'([\w-]+)': ([\d.]+)/g)].map(([, k, v]) => [k, +v])),
	]),
)

const luminance = (hex: string) => {
	const [r, g, b] = [1, 3, 5].map((at) => {
		const part = Number.parseInt(hex.slice(at, at + 2), 16) / 255
		return part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4
	})
	return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string) => {
	const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y)
	return (light + 0.05) / (dark + 0.05)
}

describe.each<Theme>(['dark', 'light'])('the %s theme', (theme) => {
	it('has every colour of the design', () => {
		expect(colours.length).toBe(21)
		const wanted = Object.fromEntries(colours.map((c) => [c.name, c[theme].toLowerCase()]))
		expect(onPage[theme]).toMatchObject(wanted)
	})

	const colour = (name: string) => onPage[theme][name]

	it.each([
		['text-primary', ['surface-body', 'surface-sheet', 'surface-control', 'surface-field']],
		['text-secondary', ['surface-body', 'surface-sheet', 'surface-field']],
		['text-inverse', ['text-primary', 'state-off']],
		['state-ok', ['surface-body', 'surface-sheet']],
	])('%s can be read', (words, grounds) => {
		for (const ground of grounds) {
			expect(contrast(colour(words), colour(ground)), ground).toBeGreaterThanOrEqual(4.5)
		}
	})

	it.each([
		['lamp-ink', 'surface-panel'],
		['lamp-off', 'surface-panel'],
		['lamp-ok', 'surface-panel'],
		['state-off', 'surface-body'], // the cents, 32 px high and bold
		['state-focus', 'surface-body'],
		['state-focus', 'surface-sheet'],
	])('%s stands out from %s', (lamp, ground) => {
		expect(contrast(colour(lamp), colour(ground))).toBeGreaterThanOrEqual(3)
	})
})

it('the sizes, the corners and the times are the ones of the design', () => {
	const px = (values: Record<string, number>, group: string) =>
		Object.fromEntries(Object.entries(values).map(([k, v]) => [`${group}-${k}`, `${v}px`]))
	// The lamps' own sizes are in the code that draws them
	const lengths = Object.fromEntries(
		Object.entries(sizes.Size).filter(([name]) => !/^(lamp|icon)-/.test(name)),
	)
	expect(onPage.dark).toMatchObject({
		...px(sizes.Space, 'space'),
		...px(sizes.Radius, 'radius'),
		...px(lengths, 'size'),
		...Object.fromEntries(
			Object.entries(sizes.Motion).map(([k, v]) => [`duration-${k}`, `${v}ms`]),
		),
	})
	expect(Object.keys(lengths)).toHaveLength(5)
})

it('every custom property that is used exists', () => {
	const sources = import.meta.glob<string>(['../**/*.vue', '../**/*.ts', './styles/*.css'], {
		query: '?raw',
		import: 'default',
		eager: true,
	})
	const all = Object.values(sources).join('\n')
	const set = new Set([...all.matchAll(/(--[\w-]+)['"]?\s*:/g)].map(([, name]) => name))
	const used = new Set([...all.matchAll(/var\((--[\w-]+)/g)].map(([, name]) => name))
	expect(used.size).toBeGreaterThan(40)
	expect([...used].filter((name) => !set.has(name))).toEqual([])
})
