/** The virtual instrument behaves like a real one where the tuner can tell the difference. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { VirtualInstrument, type PluckOptions } from './virtualInstrument'

const SILENT_ROOM = { noise: 0 }
/** A pure tone that hardly fades, so its level and pitch can be read off the samples */
const TONE: PluckOptions = { harmonics: [1], decay: 1000, amplitude: 0.3 }

/** Let `ms` pass and return the samples heard in them */
function hear(instrument: VirtualInstrument, ms: number) {
	vi.advanceTimersByTime(ms)
	const samples = new Float32Array(Math.round((instrument.sampleRate * ms) / 1000))
	instrument.fill(samples)
	return samples
}
const peak = (samples: Float32Array) => samples.reduce((max, v) => Math.max(max, Math.abs(v)), 0)
/** Hz, from the first and the last upward zero crossing */
function pitchOf(samples: Float32Array, rate: number) {
	const crossings: number[] = []
	for (let i = 1; i < samples.length; i++) {
		if (samples[i - 1] < 0 && samples[i] >= 0) {
			crossings.push(i - samples[i] / (samples[i] - samples[i - 1]))
		}
	}
	return ((crossings.length - 1) * rate) / (crossings[crossings.length - 1] - crossings[0])
}
const cents = (hz: number, from: number) => 1200 * Math.log2(hz / from)

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance', 'Date'] })
})
afterEach(() => {
	vi.useRealTimers()
})

describe('the virtual instrument', () => {
	it('a string plucked again replaces its own sound: it cannot ring twice', () => {
		const instrument = new VirtualInstrument(SILENT_ROOM)
		instrument.pluck(110, TONE)
		hear(instrument, 500)
		instrument.pluck(110 * 2 ** (20 / 1200), TONE)
		hear(instrument, 300)
		expect(peak(hear(instrument, 200))).toBeCloseTo(0.3, 2)
	})

	it('another string adds to it', () => {
		const instrument = new VirtualInstrument(SILENT_ROOM)
		instrument.pluck(110, TONE)
		instrument.pluck(146.8, TONE)
		hear(instrument, 300)
		expect(peak(hear(instrument, 200))).toBeGreaterThan(0.55)
	})

	it('a sound already heard does not change afterwards, noise included', () => {
		const instrument = new VirtualInstrument({ noise: 0.1 })
		instrument.pluck(110)
		hear(instrument, 100)
		const before = new Float32Array(2400)
		instrument.fill(before)
		vi.advanceTimersByTime(20)
		const after = new Float32Array(2400 + 960)
		instrument.fill(after)
		expect([...after.subarray(0, 2400)]).toEqual([...before])
	})

	it('a bowed note swells to full loudness over its attack', () => {
		const instrument = new VirtualInstrument(SILENT_ROOM)
		instrument.pluck(200, { ...TONE, attack: 0.3 })
		expect(peak(hear(instrument, 50))).toBeLessThan(0.06)
		hear(instrument, 250)
		expect(peak(hear(instrument, 50))).toBeCloseTo(0.3, 2)
	})

	it('a plucked note starts sharp and settles onto its pitch', () => {
		const instrument = new VirtualInstrument(SILENT_ROOM)
		instrument.pluck(200, { ...TONE, glide: { cents: 20, seconds: 0.5 } })
		const first = cents(pitchOf(hear(instrument, 50), 48000), 200)
		expect(first).toBeGreaterThan(18)
		expect(first).toBeLessThan(20)
		hear(instrument, 425)
		const at500 = cents(pitchOf(hear(instrument, 50), 48000), 200)
		expect(at500).toBeCloseTo(20 / Math.E, 0)
		hear(instrument, 3000)
		expect(cents(pitchOf(hear(instrument, 50), 48000), 200)).toBeCloseTo(0, 1)
	})
})
