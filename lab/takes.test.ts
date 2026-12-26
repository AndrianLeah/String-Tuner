import { describe, expect, it } from 'vitest'
import { createTakeRecorder, TAKES } from './takes'

const RATE = 48000

/** `ms` of a quiet room, or of a note that dies away */
function sound(ms: number, level: number, decay = 0) {
	const out = new Float32Array((ms * RATE) / 1000)
	for (let i = 0; i < out.length; i++) {
		const t = i / RATE
		const noise = 0.0004 * Math.sin(i * 12.9898) * Math.cos(i * 78.233)
		out[i] = noise + level * Math.exp(-decay * t) * Math.sin(2 * Math.PI * 110 * t)
	}
	return out
}

/** Feeds the sound 128 samples at a time, as the browser does; the takes it gave */
function hear(recorder: ReturnType<typeof createTakeRecorder>, samples: Float32Array) {
	const takes: Float32Array[] = []
	const states = new Set<string>()
	for (let i = 0; i + 128 <= samples.length; i += 128) {
		const { state, take } = recorder.feed(samples.subarray(i, i + 128))
		states.add(state)
		if (take) takes.push(take)
	}
	return { takes, states: [...states] }
}

describe('the list of takes', () => {
	it('is every string, three ways, in three tunings: 54, each with its own name', () => {
		expect(TAKES).toHaveLength(54)
		expect(new Set(TAKES.map((t) => t.id)).size).toBe(54)
	})

	it('retunes the guitar only once, at the end', () => {
		expect([...new Set(TAKES.map((t) => t.tuning))]).toEqual(['standard', 'capo2', 'half-down'])
	})

	it('says the note each string should give', () => {
		const note = (id: string) => TAKES.find((t) => t.id === id)?.note
		expect(note('standard-6-soft')).toBe('E2')
		expect(note('capo2-6-soft')).toBe('F#2')
		expect(note('capo2-2-hard')).toBe('C#4')
		expect(note('half-down-6-soft')).toBe('D#2')
		expect(note('half-down-1-normal')).toBe('D#4')
	})
})

describe('recording a take', () => {
	it.each([0.004, 0.05, 0.8])('starts by itself at a pluck of level %f', (level) => {
		const recorder = createTakeRecorder(RATE)
		expect(hear(recorder, sound(1500, 0)).takes).toHaveLength(0)
		const { takes } = hear(recorder, sound(4500, level, 1))
		expect(takes).toHaveLength(1)
		expect(takes[0]).toHaveLength(4 * RATE)
		// 0.3 s of the room before the pluck
		const pluck = takes[0].findIndex((x) => Math.abs(x) > level / 4)
		expect(pluck / RATE).toBeGreaterThan(0.27)
		expect(pluck / RATE).toBeLessThan(0.31)
	})

	it('waits for the strings to be muted before the next one', () => {
		const recorder = createTakeRecorder(RATE)
		hear(recorder, sound(1500, 0))
		hear(recorder, sound(4000, 0.5, 0.2))
		const still = hear(recorder, sound(2000, 0.2, 0.2))
		expect(still.takes).toHaveLength(0)
		expect(still.states.at(-1)).toBe('mute')
		expect(hear(recorder, sound(1500, 0)).states.at(-1)).toBe('ready')
		expect(hear(recorder, sound(4500, 0.5, 1)).takes).toHaveLength(1)
	})

	it('works in a noisy room too', () => {
		const recorder = createTakeRecorder(RATE)
		const noisy = (ms: number, level: number) => {
			const samples = sound(ms, level, 1)
			return samples.map((x, i) => x + 0.006 * Math.sin(i * 0.37) * Math.cos(i * 1.91))
		}
		expect(hear(recorder, noisy(1500, 0)).states.at(-1)).toBe('ready')
		expect(hear(recorder, noisy(4500, 0.2)).takes).toHaveLength(1)
		expect(hear(recorder, noisy(1500, 0)).states.at(-1)).toBe('ready')
	})

	it('a take thrown away while it runs starts over', () => {
		const recorder = createTakeRecorder(RATE)
		hear(recorder, sound(1500, 0))
		hear(recorder, sound(1000, 0.5, 1))
		recorder.restart()
		expect(hear(recorder, sound(4000, 0)).takes).toHaveLength(0)
	})
})
