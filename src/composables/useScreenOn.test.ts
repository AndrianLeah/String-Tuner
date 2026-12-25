// @vitest-environment happy-dom
/** Tuning takes minutes without touching the phone: the screen must stay on, and come back well. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import { PRESET_TUNINGS, type TuningPreset } from '../data/tunings'
import { installFakeAudio, VirtualInstrument } from '../test/virtualInstrument'
import { useScreenOn } from './useScreenOn'
import { useTuner } from './useTuner'

const GUITAR = PRESET_TUNINGS.find((t) => t.id === 'std6') as TuningPreset

/** A browser that can keep the screen on; how many locks are held now, and were ever asked for */
function wakeLock() {
	const held = new Set<object>()
	const request = vi.fn(async () => {
		const lock = {
			released: false,
			async release() {
				lock.released = true
				held.delete(lock)
			},
		}
		held.add(lock)
		return lock
	})
	return {
		held,
		request,
		releaseAll: () => [...held].forEach((l) => void (l as WakeLock).release()),
	}
}
type WakeLock = { release(): Promise<void> }

function showPage(shown: boolean) {
	vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(shown ? 'visible' : 'hidden')
	document.dispatchEvent(new Event('visibilitychange'))
}
const settle = async () => {
	await nextTick()
	await Promise.resolve()
	await Promise.resolve()
}

afterEach(() => {
	vi.unstubAllGlobals()
	vi.restoreAllMocks()
	vi.useRealTimers()
})

describe('the screen', () => {
	it('stays on while listening, and is let go at Stop', async () => {
		const lock = wakeLock()
		vi.stubGlobal('navigator', { wakeLock: lock })
		const active = ref(false)
		useScreenOn(active)
		await settle()
		expect(lock.request).not.toHaveBeenCalled()
		active.value = true
		await settle()
		expect(lock.request).toHaveBeenCalledExactlyOnceWith('screen')
		expect(lock.held.size).toBe(1)
		active.value = false
		await settle()
		expect(lock.held.size).toBe(0)
	})

	it('is let go even when Stop comes before the answer', async () => {
		const lock = wakeLock()
		vi.stubGlobal('navigator', { wakeLock: lock })
		const active = ref(false)
		useScreenOn(active)
		active.value = true
		await nextTick()
		active.value = false
		await settle()
		await settle()
		expect(lock.held.size).toBe(0)
	})

	it('is asked for again when the page is shown again, only if still listening', async () => {
		const lock = wakeLock()
		vi.stubGlobal('navigator', { wakeLock: lock })
		const active = ref(true)
		useScreenOn(active)
		await settle()
		showPage(false)
		lock.releaseAll() // the browser does it by itself
		showPage(true)
		await settle()
		expect(lock.request).toHaveBeenCalledTimes(2)
		expect(lock.held.size).toBe(1)

		active.value = false
		await settle()
		showPage(false)
		showPage(true)
		await settle()
		expect(lock.request).toHaveBeenCalledTimes(2)
	})

	it('nothing happens where it is missing or refused', async () => {
		const active = ref(true)
		vi.stubGlobal('navigator', {})
		useScreenOn(active)
		await settle()
		const refused = vi.fn(() => Promise.reject(new DOMException('no', 'NotAllowedError')))
		vi.stubGlobal('navigator', { wakeLock: { request: refused } })
		useScreenOn(active)
		await settle()
		expect(refused).toHaveBeenCalledOnce()
	})
})

describe('the sound', () => {
	beforeEach(() => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance', 'Date'] })
		vi.spyOn(console, 'log').mockImplementation(() => {})
	})

	it.each(['suspended', 'interrupted'])('%s: wakes up when the page comes back', async (state) => {
		const { context } = installFakeAudio(new VirtualInstrument())
		const tuner = useTuner(ref(GUITAR))
		await tuner.start()
		context.state = state
		showPage(false)
		expect(context.resume).not.toHaveBeenCalled()
		showPage(true)
		expect(context.resume).toHaveBeenCalledOnce()

		tuner.stop()
		showPage(true)
		expect(context.resume).toHaveBeenCalledOnce()
	})

	it('listening keeps the screen on', async () => {
		installFakeAudio(new VirtualInstrument())
		const lock = wakeLock()
		vi.stubGlobal('navigator', { ...navigator, wakeLock: lock })
		const tuner = useTuner(ref(GUITAR))
		await tuner.start()
		await settle()
		expect(lock.held.size).toBe(1)
		tuner.stop()
		await settle()
		expect(lock.held.size).toBe(0)
	})
})
