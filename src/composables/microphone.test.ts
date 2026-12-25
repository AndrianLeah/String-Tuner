// @vitest-environment happy-dom
/** Everything that can go wrong with the microphone, and what the player reads about it. */
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import GuitarTuner from '../components/GuitarTuner.vue'
import { PRESET_TUNINGS, type TuningPreset } from '../data/tunings'
import { i18n } from '../i18n'
import { installFakeAudio, VirtualInstrument } from '../test/virtualInstrument'
import { useTuner } from './useTuner'

const platform = vi.hoisted(() => ({ name: 'web' }))
vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: () => platform.name } }))

const GUITAR = PRESET_TUNINGS.find((t) => t.id === 'std6') as TuningPreset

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
