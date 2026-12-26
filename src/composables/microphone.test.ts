// @vitest-environment happy-dom
/** Everything that can go wrong with the microphone, and what the player reads about it. */
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import GuitarTuner from '../components/GuitarTuner.vue'
import { PRESET_TUNINGS, type TuningPreset } from '../data/tunings'
import { i18n } from '../i18n'
import { openTuner } from '../test/session'
import { installFakeAudio, VirtualInstrument } from '../test/virtualInstrument'
import { useTuner } from './useTuner'

const platform = vi.hoisted(() => ({ name: 'web' }))
vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: () => platform.name } }))

const GUITAR = PRESET_TUNINGS.find((t) => t.id === 'std6') as TuningPreset

type Session = Awaited<ReturnType<typeof openTuner>>

/** The browser refuses the microphone, in its own words */
function refuse(name: string) {
	const error =
		name === 'TypeError'
			? new TypeError('BROWSER WORDS')
			: Object.assign(new Error('BROWSER WORDS'), { name })
	vi.stubGlobal('navigator', {
		language: 'en',
		mediaDevices: { getUserMedia: () => Promise.reject(error) },
	})
}

function screen() {
	const wrapper = mount(GuitarTuner, { global: { plugins: [i18n] }, attachTo: document.body })
	return {
		wrapper,
		text: () => wrapper.text(),
		async press() {
			await wrapper.find('.controls .ui-button').trigger('click')
			await vi.advanceTimersByTimeAsync(50)
		},
	}
}

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance', 'Date'] })
	vi.spyOn(console, 'log').mockImplementation(() => {})
	installFakeAudio(new VirtualInstrument())
	i18n.global.locale.value = 'en'
	platform.name = 'web'
})
afterEach(() => {
	document.body.innerHTML = ''
	vi.useRealTimers()
	vi.unstubAllGlobals()
	vi.restoreAllMocks()
})

it.each([
	['NotAllowedError', 'blocked'],
	['SecurityError', 'blocked'],
	['NotFoundError', 'missing'],
	['OverconstrainedError', 'missing'],
	['NotReadableError', 'busy'],
	['AbortError', 'busy'],
	['TypeError', 'failed'],
])('%s is "%s"', async (name, problem) => {
	refuse(name)
	const tuner = useTuner(ref(GUITAR))
	await tuner.start()
	expect(tuner.problem.value).toBe(problem)
	expect(tuner.isListening.value).toBe(false)
})

it('no microphone API at all: failed, not a crash', async () => {
	vi.stubGlobal('navigator', { language: 'en' })
	const tuner = useTuner(ref(GUITAR))
	await tuner.start()
	expect(tuner.problem.value).toBe('failed')
})

describe('the microphone stops while listening', () => {
	it('stops the tuner, and says it was lost', async () => {
		const { endTrack } = installFakeAudio(new VirtualInstrument())
		const tuner = useTuner(ref(GUITAR))
		await tuner.start()
		expect(tuner.isListening.value).toBe(true)
		endTrack()
		expect(tuner.isListening.value).toBe(false)
		expect(tuner.problem.value).toBe('lost')
		expect(tuner.level.value).toBe(0)
	})

	it('a session already stopped has nothing to lose', async () => {
		const { endTrack } = installFakeAudio(new VirtualInstrument())
		const tuner = useTuner(ref(GUITAR))
		await tuner.start()
		tuner.stop()
		endTrack()
		expect(tuner.problem.value).toBeNull()
	})
})

describe('the sound stops without a word', () => {
	it.each([
		['its clock', (s: Session) => (s.context.state = 'interrupted')],
		['the microphone, muted by a call', (s: Session) => (s.track.muted = true)],
	])('%s: nothing is confirmed from it, and after 2 seconds it is said', async (_what, stop) => {
		const session = await openTuner(GUITAR)
		session.pluck(1)
		session.run(400)
		expect(session.tuner.hint.value).toBe('in-range')
		stop(session)
		if (session.track.muted) session.instrument.mute()
		session.run(1700)
		expect(session.tuner.tunedStrings.value.size).toBe(0)
		expect(session.tuner.hint.value).toBeNull()
		expect(session.tuner.isListening.value).toBe(true)
		session.run(800)
		expect(session.tuner.isListening.value).toBe(false)
		expect(session.tuner.problem.value).toBe('lost')
	})

	it('a moment without it is no reason to stop: it is asked to go on, and does', async () => {
		const session = await openTuner(GUITAR)
		session.context.resume.mockImplementation(async () => {
			session.context.state = 'running'
		})
		session.run(300)
		session.context.state = 'suspended'
		await vi.advanceTimersByTimeAsync(600)
		expect(session.context.resume).toHaveBeenCalled()
		session.pluck(1)
		session.run(1600)
		expect(session.tuner.tunedStrings.value.has(1)).toBe(true)
	})

	it('coming back from a locked phone counts from then, not from when it was locked', async () => {
		const session = await openTuner(GUITAR)
		session.run(300)
		session.context.state = 'suspended'
		// The page sleeps: no ticks at all for a minute
		const frame = vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((next) => {
			frame.mockRestore()
			return Number(setTimeout(() => next(performance.now()), 60_000))
		})
		await vi.advanceTimersByTimeAsync(61_000)
		expect(session.tuner.isListening.value).toBe(true)
		session.context.state = 'running'
		session.run(3000)
		expect(session.tuner.problem.value).toBeNull()
	})

	it('nothing but zeros, as from a microphone switched off: said after 8 seconds', async () => {
		const session = await openTuner(GUITAR, { noise: 0 })
		session.run(7500)
		expect(session.tuner.isListening.value).toBe(true)
		session.run(800)
		expect(session.tuner.isListening.value).toBe(false)
		expect(session.tuner.problem.value).toBe('silent')
	})

	it('…and the session is over: no string is left on the screen', async () => {
		const session = await openTuner(GUITAR, { noise: 0 })
		session.pluck(1, { duration: 1.8 })
		session.run(1600)
		expect(session.tuner.tunedStrings.value.size).toBe(1)
		session.run(9000)
		expect(session.tuner.problem.value).toBe('silent')
		expect(session.tuner.tunedStrings.value.size).toBe(0)
		expect(session.tuner.stringIndex.value).toBeNull()
	})
})

it('starting again clears the problem', async () => {
	refuse('NotAllowedError')
	const tuner = useTuner(ref(GUITAR))
	await tuner.start()
	installFakeAudio(new VirtualInstrument())
	await tuner.start()
	expect(tuner.problem.value).toBeNull()
	expect(tuner.isListening.value).toBe(true)
	tuner.stop()
})

describe('what the player reads', () => {
	it('what happened, what to do, and a way to try again; never the browser’s own words', async () => {
		refuse('NotAllowedError')
		const { text, press, wrapper } = screen()
		await press()
		expect(wrapper.find('[role="alert"]').text()).toContain('The microphone is blocked')
		expect(text()).toContain('Tap the icon next to the web address')
		expect(wrapper.find('.controls .ui-button').text()).toBe('Try again')
		expect(text()).not.toContain('BROWSER WORDS')

		installFakeAudio(new VirtualInstrument())
		await press()
		expect(text()).not.toContain('The microphone is blocked')
		expect(text()).toContain('Pluck a string')
		wrapper.unmount()
	})

	it('on Android: the phone’s settings, not the web address', async () => {
		platform.name = 'android'
		refuse('NotAllowedError')
		const { text, press, wrapper } = screen()
		await press()
		expect(text()).toContain('Open the phone’s settings, allow the microphone for String Tuner')
		expect(text()).not.toContain('web address')
		wrapper.unmount()
	})

	it('in Italian too', async () => {
		i18n.global.locale.value = 'it'
		refuse('NotReadableError')
		const { text, press, wrapper } = screen()
		await press()
		expect(text()).toContain('Il microfono è occupato')
		expect(text()).toContain('Riprova')
		wrapper.unmount()
	})

	it('a microphone that gives no sound: to look whether it is switched off', async () => {
		installFakeAudio(new VirtualInstrument({ noise: 0 }))
		const { text, press, wrapper } = screen()
		await press()
		await vi.advanceTimersByTimeAsync(8500)
		await nextTick()
		expect(text()).toContain('No sound from the microphone')
		expect(text()).toContain('Check that it is not switched off')
		wrapper.unmount()
	})

	it('while the device asks for permission: what to do, and that the sound stays here', async () => {
		vi.stubGlobal('navigator', {
			language: 'en',
			mediaDevices: { getUserMedia: () => new Promise(() => {}) },
		})
		const { text, press, wrapper } = screen()
		await press()
		expect(text()).not.toContain('Allow the microphone') // already allowed: over in a moment
		await vi.advanceTimersByTimeAsync(400)
		await nextTick()
		expect(text()).toContain('Allow the microphone')
		expect(text()).toContain('The sound never leaves it')
		wrapper.unmount()
	})
})
