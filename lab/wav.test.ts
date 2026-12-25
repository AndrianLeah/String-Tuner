import { expect, it } from 'vitest'
import { encodeWav } from './wav'

it('writes a mono 16-bit file that decodes back to the same sound', async () => {
	const samples = Float32Array.from({ length: 4800 }, (_, i) => 0.9 * Math.sin(i / 7))
	samples.set([1, -1, 0], 0)
	const blob = encodeWav(samples, 48000)
	expect(blob.type).toBe('audio/wav')
	const view = new DataView(await blob.arrayBuffer())
	const text = (at: number) =>
		String.fromCharCode(...Array.from({ length: 4 }, (_, i) => view.getUint8(at + i)))

	expect([text(0), text(8), text(12), text(36)]).toEqual(['RIFF', 'WAVE', 'fmt ', 'data'])
	expect(view.getUint32(4, true)).toBe(view.byteLength - 8)
	expect(view.getUint16(20, true)).toBe(1) // PCM
	expect(view.getUint16(22, true)).toBe(1) // channels
	expect(view.getUint32(24, true)).toBe(48000)
	expect(view.getUint32(28, true)).toBe(96000) // bytes a second
	expect(view.getUint16(32, true)).toBe(2)
	expect(view.getUint16(34, true)).toBe(16) // bits
	expect(view.getUint32(40, true)).toBe(samples.length * 2)

	let worst = 0
	samples.forEach((x, i) => {
		worst = Math.max(worst, Math.abs(view.getInt16(44 + i * 2, true) / 32767 - x))
	})
	expect(worst).toBeLessThanOrEqual(1 / 32767)
})

it('a sound over full scale is cut, never wrapped round', async () => {
	const view = new DataView(await encodeWav(Float32Array.of(1.5, -1.5), 48000).arrayBuffer())
	expect([view.getInt16(44, true), view.getInt16(46, true)]).toEqual([32767, -32767])
})
