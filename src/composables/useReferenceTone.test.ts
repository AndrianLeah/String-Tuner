// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope } from 'vue'
import { useReferenceTone } from './useReferenceTone'

interface Ramp {
	value: number
	at: number
}

/** What reached the speaker: each tone with its frequency, its start, its end and its volume */
let tones: { hz: number; from: number; to: number; ramps: Ramp[]; harmonics: number[] }[] = []
let contexts: { state: string; closed: boolean }[] = []

class FakeContext {
	state = 'running'
	closed = false
	destination = {}
	constructor() {
		contexts.push(this)
	}
	get currentTime() {
		return performance.now() / 1000
	}
	resume = () => Promise.resolve()
	close() {
		this.closed = true
		return Promise.resolve()
	}
	createPeriodicWave = (_: Float32Array, imaginary: Float32Array) => ({ imaginary })
	createOscillator() {
		const tone = { hz: 0, from: Number.NaN, to: Number.NaN, ramps: [] as Ramp[], harmonics: [] }
		tones.push(tone)
		return {
			frequency: {
				set value(hz: number) {
					tone.hz = hz
				},
			},
			setPeriodicWave: (wave: { imaginary: Float32Array }) =>
				Object.assign(tone, { harmonics: [...wave.imaginary].slice(1) }),
			connect: (gain: { ramps: Ramp[] }) => (tone.ramps = gain.ramps),
			start: (at: number) => (tone.from = at),
			stop: (at: number) => (tone.to = at),
			disconnect() {},
		}
	}
	createGain() {
		const ramps: Ramp[] = []
		return {
			ramps,
			gain: {
				setValueAtTime: (value: number, at: number) => ramps.push({ value, at }),
				linearRampToValueAtTime: (value: number, at: number) => ramps.push({ value, at }),
				cancelScheduledValues: () => {},
			},
			connect() {},
			disconnect() {},
		}
	}
}

const scope = () => {
	const running = effectScope()
	return { ...running.run(useReferenceTone)!, leave: () => running.stop() }
}

beforeEach(() => {
	tones = []
	contexts = []
	vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance', 'Date'] })
	vi.stubGlobal('AudioContext', FakeContext)
})
afterEach(() => {
	vi.useRealTimers()
	vi.unstubAllGlobals()
})

describe('a tone', () => {
	it('has the overtones a small speaker needs to give a low string', () => {
		scope().play(0, 82.4)
		expect(tones[0].hz).toBe(82.4)
		expect(tones[0].harmonics.map((h) => +h.toFixed(2))).toEqual([1, 0.6, 0.4, 0.25, 0.15, 0.1])
	})

	it('comes in over 20 ms and goes out over 80, without a click', () => {
		const tone = scope()
		vi.advanceTimersByTime(1000)
		tone.play(0, 82.4)
		const [silent, full] = tones[0].ramps
		expect(silent.value).toBe(0)
		expect(full.value).toBeGreaterThan(0.2)
		expect(full.at - silent.at).toBeCloseTo(0.02, 5)
		vi.advanceTimersByTime(1000)
		void tone.stop()
		const [held, gone] = tones[0].ramps.slice(-2)
		expect(held.value).toBe(full.value)
		expect(gone).toEqual({ value: 0, at: expect.closeTo(2.08, 5) })
		expect(tones[0].to).toBeGreaterThanOrEqual(gone.at)
	})

	it('stops by itself after 20 seconds', () => {
		const tone = scope()
		tone.play(3, 196)
		vi.advanceTimersByTime(19_900)
		expect(tone.playing.value).toBe(3)
		vi.advanceTimersByTime(200)
		expect(tone.playing.value).toBeNull()
	})

	it('gives way to another one, which has its own 20 seconds', () => {
		const tone = scope()
		tone.play(0, 82.4)
		vi.advanceTimersByTime(15_000)
		tone.play(1, 110)
		expect(tones[0].to).toBeLessThan(15.2)
		vi.advanceTimersByTime(15_000)
		expect(tone.playing.value).toBe(1)
	})

	it('stop() ends when nothing can be heard any more', async () => {
		const tone = scope()
		tone.play(0, 82.4)
		let silent = false
		void tone.stop().then(() => (silent = true))
		await vi.advanceTimersByTimeAsync(70)
		expect(silent).toBe(false)
		await vi.advanceTimersByTimeAsync(20)
		expect(silent).toBe(true)
		await tone.stop() // nothing plays: at once
	})

	it('stops with the page out of sight, and with the screen it belongs to', () => {
		const tone = scope()
		tone.play(0, 82.4)
		vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
		document.dispatchEvent(new Event('visibilitychange'))
		expect(tone.playing.value).toBeNull()
		tone.play(0, 82.4)
		tone.leave()
		expect(tone.playing.value).toBeNull()
		expect(contexts.every((context) => context.closed)).toBe(true)
		vi.restoreAllMocks()
	})
})
