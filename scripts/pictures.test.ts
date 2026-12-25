import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const page = readFileSync('index.html', 'utf8')
const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'))

/** What a picture really is, from its first bytes: [type, width, height] */
function look(file: string): [string, number, number] {
	const bytes = readFileSync(file)
	const word = (at: number, end: number) => bytes.toString('latin1', at, end)
	if (word(1, 4) === 'PNG') return ['image/png', bytes.readUInt32BE(16), bytes.readUInt32BE(20)]
	if (word(8, 12) === 'WEBP') {
		const type = 'image/webp'
		if (word(12, 16) === 'VP8X') {
			return [type, bytes.readUIntLE(24, 3) + 1, bytes.readUIntLE(27, 3) + 1]
		}
		if (word(12, 16) === 'VP8L') {
			const bits = bytes.readUInt32LE(21)
			return [type, (bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1]
		}
		return [type, bytes.readUInt16LE(26) & 0x3fff, bytes.readUInt16LE(28) & 0x3fff]
	}
	throw new Error(`${file}: a kind of picture this test does not know`)
}

interface Listed {
	src: string
	type: string
	sizes: string
	purpose?: string
}

describe('the manifest', () => {
	it.each<Listed>([...manifest.icons, ...manifest.screenshots])(
		'$src is what it is said to be',
		({ src, type, sizes }) => {
			const [really, width, height] = look(`public/${src}`)
			expect([really, `${width}x${height}`]).toEqual([type, sizes])
		},
	)

	it('has the two sizes an installed app needs, as they are and to be cut into any shape', () => {
		const sizesFor = (purpose: string) =>
			manifest.icons.filter((i: Listed) => i.purpose === purpose).map((i: Listed) => i.sizes)
		expect(sizesFor('any')).toEqual(expect.arrayContaining(['192x192', '512x512']))
		expect(sizesFor('maskable')).toEqual(['192x192', '512x512'])
		expect(manifest.icons.every((i: Listed) => ['any', 'maskable'].includes(i.purpose!))).toBe(true)
	})
})

it('the colour around the app is the one it has', () => {
	const [, body] = readFileSync('src/ui/styles/tokens.css', 'utf8').match(/--surface-body: (#\w+)/)!
	const [, around] = page.match(/name="theme-color" content="(#\w+)"/)!
	const colours = [around, manifest.theme_color, manifest.background_color]
	expect(colours.map((colour) => colour.toLowerCase())).toEqual([body, body, body])
})

it('every file the page names is there', () => {
	const named = [
		...page.matchAll(/(?:href|content)="(?:\/|https:\/\/[^"]*\/String-Tuner\/)([^"/]+\.\w+)"/g),
	]
	expect(named.length).toBeGreaterThanOrEqual(5)
	for (const [, file] of named) expect(existsSync(`public/${file}`), file).toBe(true)
	expect(look('public/apple-touch-icon.png')).toEqual(['image/png', 180, 180])
})
