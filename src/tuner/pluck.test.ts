/** The pluck finder on the virtual instrument, 16 ms at a time as the capture runs it. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { noteToFrequency } from '../data/tunings'
import {
	VirtualInstrument,
	type InstrumentOptions,
	type PluckOptions,
} from '../test/virtualInstrument'
import { MAX_RAW_LENGTH } from './detector'
import { centsOff } from './pitch'
import { createPluckFinder, type PitchRange } from './pluck'

const E2 = noteToFrequency('E', 2)
const A2 = noteToFrequency('A', 2)
const D3 = noteToFrequency('D', 3)
const G3 = noteToFrequency('G', 3)
const B3 = noteToFrequency('B', 3)
const E4 = noteToFrequency('E', 4)
const beyond = (low: number, high: number): PitchRange => ({
	lowHz: low * 2 ** (-500 / 1200),
	highHz: high * 2 ** (500 / 1200),
})
const GUITAR = beyond(E2, E4)

interface Onset {
	/** ms since the last pluck */
	after: number
	hz: number
	alone: boolean
}

/** A player and a finder in the same room */
function room(range: PitchRange = GUITAR, options: InstrumentOptions = {}) {
	const instrument = new VirtualInstrument(options)
	const finder = createPluckFinder(range, instrument.sampleRate)
	const samples = new Float32Array(MAX_RAW_LENGTH)
	let plucked = performance.now()
	/** Listen for `ms`: the onsets told, and how long the finder said a note was starting */
	function listen(ms: number) {
		const onsets: Onset[] = []
		let startingMs = 0
		for (let t = 0; t < ms; t += 16) {
			vi.advanceTimersByTime(16)
			instrument.fill(samples)
			const { onset, starting, alone } = finder.hear(samples, performance.now())
			if (onset !== null) onsets.push({ after: performance.now() - plucked, hz: onset, alone })
			if (starting) startingMs += 16
		}
		return { onsets, startingMs }
	}
	return {
		finder,
		listen,
		pluck(hz: number, sound?: PluckOptions) {
			plucked = performance.now()
			instrument.pluck(hz, sound)
		},
	}
}

/** One onset, within 60 cents of `hz` */
function expectOnly(onsets: Onset[], hz: number, label = '') {
	expect(onsets, label).toHaveLength(1)
	expect(Math.abs(centsOff(onsets[0].hz, hz)), label).toBeLessThan(60)
}

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance', 'Date'] })
})
afterEach(() => {
	vi.useRealTimers()
})

describe('a note plucked in a quiet room', () => {
	it.each([
		['E2', E2],
		['A2', A2],
		['D3', D3],
		['G3', G3],
		['B3', B3],
		['E4', E4],
	])('%s is told once, within 112 ms of the pluck', (name, hz) => {
		const { listen, pluck } = room()
		expect(listen(300).onsets).toEqual([])
		pluck(hz)
		const { onsets } = listen(1500)
		expectOnly(onsets, hz, name)
		expect(onsets[0].after).toBeLessThanOrEqual(112)
	})

	it('until it is told, a note is starting; once told, no more', () => {
		const { listen, pluck } = room()
		listen(300)
		pluck(G3)
		expect(listen(48).startingMs).toBeGreaterThan(0)
		listen(100)
		expect(listen(1000).startingMs).toBe(0)
	})
})

describe('a note plucked while another string rings', () => {
	it('E4 over a ringing E2, whose 4th harmonic it is', () => {
		const { listen, pluck } = room()
		pluck(E2)
		listen(1500)
		pluck(E4)
		expectOnly(listen(1500).onsets, E4)
	})

	it('E2 over a ringing E4', () => {
		const { listen, pluck } = room()
		pluck(E4)
		listen(1500)
		pluck(E2)
		expectOnly(listen(1500).onsets, E2)
	})

	it('the same string again', () => {
		const { listen, pluck } = room()
		pluck(A2)
		listen(1200)
		pluck(A2)
		expectOnly(listen(1200).onsets, A2)
	})
})

it('says whether the note is alone, or over other strings', () => {
	const { listen, pluck } = room()
	pluck(E2)
	expect(listen(200).onsets[0].alone).toBe(true)
	listen(1000)
	pluck(D3)
	expect(listen(200).onsets[0].alone).toBe(false)
	listen(12_000) // both have died away
	pluck(D3)
	expect(listen(200).onsets[0].alone).toBe(true)
})

describe('what is not a new note', () => {
	it('two strings that beat against each other as they ring', () => {
		const { listen, pluck } = room(beyond(noteToFrequency('D', 2), noteToFrequency('D', 4)))
		pluck(noteToFrequency('D', 2) * 2 ** (-40 / 1200))
		expect(listen(500).onsets).toHaveLength(1)
		pluck(D3)
		expect(listen(3000).onsets).toHaveLength(1)
	})

	it('8 seconds of a noisy room', () => {
		expect(room(GUITAR, { noise: 0.06 }).listen(8000).onsets).toEqual([])
	})

	it('a peg being turned, 40 cents a second', () => {
		const { listen, pluck } = room()
		pluck(D3, { centsPerSecond: 40, decay: 4 })
		expect(listen(2000).onsets).toHaveLength(1)
	})
})

it('a bowed note that takes 300 ms to swell is one note', () => {
	const violin = beyond(G3, noteToFrequency('E', 5))
	const { listen, pluck } = room(violin)
	pluck(G3, { attack: 0.3, decay: 30, duration: 2, amplitude: 0.15 })
	expectOnly(listen(2000).onsets, G3)
})

it('nothing outside its range is told', () => {
	const bass = beyond(noteToFrequency('E', 1), noteToFrequency('G', 2))
	const { listen, pluck } = room(bass)
	for (const hz of [B3, E4, noteToFrequency('A', 5)]) {
		pluck(hz)
		for (const onset of listen(800).onsets) {
			expect(onset.hz).toBeGreaterThanOrEqual(bass.lowHz)
			expect(onset.hz).toBeLessThanOrEqual(bass.highHz)
		}
	}
})

it('after a reset, a string that is ringing counts as new', () => {
	const { finder, listen, pluck } = room()
	pluck(A2)
	listen(600)
	finder.reset()
	expectOnly(listen(400).onsets, A2)
})
