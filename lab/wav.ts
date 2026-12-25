/** A mono 16-bit WAV file, the plainest there is: every program opens it and nothing is lost to compression. */
export function encodeWav(samples: Float32Array, sampleRate: number): Blob {
	const HEADER = 44
	const view = new DataView(new ArrayBuffer(HEADER + samples.length * 2))
	const text = (at: number, value: string) => {
		for (let i = 0; i < value.length; i++) view.setUint8(at + i, value.charCodeAt(i))
	}
	text(0, 'RIFF')
	view.setUint32(4, view.byteLength - 8, true)
	text(8, 'WAVEfmt ')
	view.setUint32(16, 16, true) // the length of what follows, up to 'data'
	view.setUint16(20, 1, true) // PCM
	view.setUint16(22, 1, true) // one channel
	view.setUint32(24, sampleRate, true)
	view.setUint32(28, sampleRate * 2, true)
	view.setUint16(32, 2, true)
	view.setUint16(34, 16, true)
	text(36, 'data')
	view.setUint32(40, samples.length * 2, true)
	for (let i = 0; i < samples.length; i++) {
		view.setInt16(HEADER + i * 2, Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), true)
	}
	return new Blob([view], { type: 'audio/wav' })
}
