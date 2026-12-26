/** Many files in one, stored as they are: sound hardly compresses, and this needs no library. */

export interface ZipEntry {
	name: string
	data: Uint8Array<ArrayBuffer>
}

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
	let c = n
	for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
	return c
})

export function crc32(data: Uint8Array): number {
	let c = 0xffffffff
	for (const byte of data) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8)
	return (c ^ 0xffffffff) >>> 0
}

/** Little-endian fields, [bytes, value] each, as the zip format lists them */
function fields(list: readonly (readonly [2 | 4, number])[]): Uint8Array<ArrayBuffer> {
	const view = new DataView(new ArrayBuffer(list.reduce((sum, [size]) => sum + size, 0)))
	let at = 0
	for (const [size, value] of list) {
		if (size === 2) view.setUint16(at, value, true)
		else view.setUint32(at, value, true)
		at += size
	}
	return new Uint8Array(view.buffer)
}

export function zip(files: readonly ZipEntry[], date = new Date()): Blob {
	const time = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1)
	const day = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate()
	const parts: Uint8Array<ArrayBuffer>[] = []
	const list: Uint8Array<ArrayBuffer>[] = []
	let at = 0
	for (const { name, data } of files) {
		const nameBytes = new TextEncoder().encode(name)
		// What the header of the file and its line in the list have in common
		const common = [
			[2, 20], // version needed
			[2, 0x0800], // names are UTF-8
			[2, 0], // stored, not compressed
			[2, time],
			[2, day],
			[4, crc32(data)],
			[4, data.length],
			[4, data.length],
			[2, nameBytes.length],
			[2, 0],
		] as const
		const header = fields([[4, 0x04034b50], ...common])
		parts.push(header, nameBytes, data)
		list.push(
			fields([[4, 0x02014b50], [2, 20], ...common, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]]),
			nameBytes,
		)
		at += header.length + nameBytes.length + data.length
	}
	const listSize = list.reduce((sum, part) => sum + part.length, 0)
	const end = fields([
		[4, 0x06054b50],
		[2, 0],
		[2, 0],
		[2, files.length],
		[2, files.length],
		[4, listSize],
		[4, at],
		[2, 0],
	])
	return new Blob([...parts, ...list, end], { type: 'application/zip' })
}
