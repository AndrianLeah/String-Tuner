import { expect, it } from 'vitest'
import { crc32, zip } from './zip'

const bytes = (text: string) => new TextEncoder().encode(text)

it('adds up as zip programs expect', () => {
	expect(crc32(bytes('123456789'))).toBe(0xcbf43926)
	expect(crc32(new Uint8Array())).toBe(0)
})

it('stores every file whole, and lists them all', async () => {
	const files = [
		{ name: 'takes.json', data: bytes('{"a":1}') },
		{ name: 'std-6-soft.wav', data: Uint8Array.from({ length: 1000 }, (_, i) => i % 251) },
	]
	const blob = zip(files, new Date(2026, 11, 26, 10, 30, 8))
	expect(blob.type).toBe('application/zip')
	const all = new Uint8Array(await blob.arrayBuffer())
	const view = new DataView(all.buffer)

	const end = all.length - 22
	expect(view.getUint32(end, true)).toBe(0x06054b50)
	expect(view.getUint16(end + 10, true)).toBe(2)
	let entry = view.getUint32(end + 16, true)
	expect(entry + view.getUint32(end + 12, true)).toBe(end)

	for (const file of files) {
		expect(view.getUint32(entry, true)).toBe(0x02014b50)
		const nameLength = view.getUint16(entry + 28, true)
		const name = new TextDecoder().decode(all.subarray(entry + 46, entry + 46 + nameLength))
		expect(name).toBe(file.name)
		expect(view.getUint16(entry + 10, true)).toBe(0) // not compressed
		expect(view.getUint32(entry + 16, true)).toBe(crc32(file.data))

		const local = view.getUint32(entry + 42, true)
		expect(view.getUint32(local, true)).toBe(0x04034b50)
		const data = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true)
		expect(all.subarray(data, data + file.data.length)).toEqual(file.data)
		entry += 46 + nameLength
	}
	expect(entry).toBe(end)
})
