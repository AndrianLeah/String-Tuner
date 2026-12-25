// @vitest-environment happy-dom
/** The main screen as the player uses it, on the virtual guitar. */
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { useConfig } from '../composables/useConfig'
import { useSettings } from '../composables/useSettings'
import { PRESET_TUNINGS, type TuningPreset } from '../data/tunings'
import { i18n } from '../i18n'
import LampPanel from '../panel/LampPanel.vue'
import { installFakeAudio, VirtualInstrument } from '../test/virtualInstrument'
import GuitarTuner from './GuitarTuner.vue'

const guitar = PRESET_TUNINGS.find((t) => t.id === 'std6') as TuningPreset
const { settings, setSetting } = useSettings()
const { selectTuning } = useConfig()

let instrument: VirtualInstrument
let audio: ReturnType<typeof installFakeAudio>

function open() {
	const wrapper = mount(GuitarTuner, { global: { plugins: [i18n] }, attachTo: document.body })
	return {
		wrapper,
		text: () => wrapper.find('main').text(),
		main: () => wrapper.find('.start-key'),
		key: (index: number) => wrapper.findAll('.string-key')[index],
		panel: () => wrapper.findComponent(LampPanel).props('state'),
		run: (ms: number) => vi.advanceTimersByTimeAsync(ms),
		async start() {
			await wrapper.find('.start-key').trigger('click')
			await vi.advanceTimersByTimeAsync(150)
		},
		pluck: (index: number, cents = 0) =>
			instrument.pluck(guitar.tuning[index].frequency * 2 ** (cents / 1200)),
	}
}

beforeEach(() => {
	vi.useFakeTimers({
		toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance', 'Date'],
	})
	vi.spyOn(console, 'log').mockImplementation(() => {})
	instrument = new VirtualInstrument()
	audio = installFakeAudio(instrument)
	i18n.global.locale.value = 'en'
	setSetting('view', 'needle')
	setSetting('capo', 0)
	setSetting('vibrate', true)
	selectTuning('std6')
})
afterEach(() => {
	document.body.innerHTML = ''
	vi.useRealTimers()
	vi.unstubAllGlobals()
	vi.restoreAllMocks()
})

describe('before Start', () => {
	it('a string plays; again, it stops; another, it changes', async () => {
		const { key, text, panel } = open()
		expect(text()).toContain('Ready to tune')
		expect(panel()).toMatchObject({ scene: 'rest' })
		await key(0).trigger('click')
		expect(text()).toContain('Playing E')
		expect(text()).toContain('82.4 Hz')
		expect(panel()).toMatchObject({ scene: 'tone', note: 'E', octave: 2 })
		await key(1).trigger('click')
		expect(text()).toContain('Playing A')
		expect(audio.tones.map((tone) => tone.playing)).toEqual([false, true])
		await key(1).trigger('click')
		expect(text()).toContain('Ready to tune')
		expect(audio.tones.some((tone) => tone.playing)).toBe(false)
	})

	it('Start stops the string first: the microphone never hears it', async () => {
		const { key, start, text } = open()
		await key(0).trigger('click')
		const heard: boolean[] = []
		const { mediaDevices } = navigator
		const getUserMedia = mediaDevices.getUserMedia
		mediaDevices.getUserMedia = (constraints) => {
			heard.push(audio.tones.some((tone) => tone.audible(performance.now() / 1000)))
			return getUserMedia(constraints)
		}
		await start()
		expect(heard).toEqual([false])
		expect(text()).toContain('Pluck a string')
	})

	it('another tuning stops the string', async () => {
		const { key, text } = open()
		await key(0).trigger('click')
		selectTuning('dropd')
		await nextTick()
		expect(text()).toContain('Ready to tune')
	})
})

describe('while listening', () => {
	it('reads the string plucked, on the panel and in words', async () => {
		const { start, pluck, run, text, panel, key } = open()
		await start()
		expect(panel().scene).toBe('level')
		pluck(4, -20)
		await run(700)
		expect(text()).toContain('Tune up')
		expect(text()).toContain('String 2')
		expect(panel()).toMatchObject({ scene: 'tune', note: 'B', octave: 3, inTune: false })
		expect(panel().cents).toBeLessThan(-15)
		expect(key(4).classes()).toContain('is-on')
	})

	it('a string locks and unlocks, and never plays', async () => {
		const { start, key, text, panel } = open()
		await start()
		await key(2).trigger('click')
		expect(text()).toContain('Pluck string 4')
		expect(text()).toContain('Locked. Tap D to unlock')
		expect(panel()).toMatchObject({ scene: 'tune', note: 'D', cents: null })
		expect(key(2).attributes('aria-pressed')).toBe('true')
		await key(2).trigger('click')
		expect(text()).toContain('Pluck a string')
		expect(audio.tones).toHaveLength(0)
	})

	it('a tap on the panel changes the view, and it is remembered; at rest it does not', async () => {
		const { start, wrapper, panel } = open()
		const tap = () => wrapper.find('.lamp-panel').trigger('pointerdown')
		await tap()
		expect(settings.value.view).toBe('needle')
		await start()
		await tap()
		expect(settings.value.view).toBe('strobe')
		await tap()
		expect(panel().view).toBe('graph')
		await tap()
		expect(settings.value.view).toBe('needle')
	})

	it('the graph has the last 4 seconds of the string that sounds', async () => {
		setSetting('view', 'graph')
		const { start, pluck, run, panel } = open()
		await start()
		pluck(1, -20)
		await run(2200)
		const { trace } = panel()
		expect(trace.length).toBeGreaterThan(9)
		expect(trace.length).toBeLessThan(20)
		expect(trace.at(-1)).toBeCloseTo(-20, 0)
		await run(4000)
		expect(panel().trace).toHaveLength(31)
		pluck(4, 15)
		await run(700)
		expect(panel().trace.length).toBeLessThan(8)
		expect(panel().trace.every((cents) => cents > 0)).toBe(true)
	})

	it('vibrates when a string is confirmed, if the setting is on and the device can', async () => {
		const vibrate = vi.fn()
		Object.assign(navigator, { vibrate })
		const { start, pluck, run, text } = open()
		await start()
		pluck(1)
		await run(1900)
		expect(text()).toContain('In tune')
		expect(vibrate.mock.calls).toEqual([[30]])
		setSetting('vibrate', false)
		pluck(2)
		await run(1900)
		expect(vibrate).toHaveBeenCalledTimes(1)
		Object.assign(navigator, { vibrate: undefined })
		setSetting('vibrate', true)
		pluck(3)
		await run(1900) // nothing to vibrate, nothing breaks
	})

	it('all in tune: the check, every string done, nothing left to stop; then ready again', async () => {
		const { start, pluck, run, text, panel, main, wrapper } = open()
		await start()
		for (let i = 0; i < 6; i++) {
			pluck(i)
			await run(1900)
			if (i === 5) break
		}
		expect(text()).toContain('All strings in tune!')
		expect(panel().scene).toBe('done')
		expect(wrapper.findAll('.string-key.is-tuned')).toHaveLength(6)
		expect(main().classes()).toContain('is-gone')
		await run(2500)
		expect(text()).toContain('Ready to tune')
		expect(main().classes()).not.toContain('is-gone')
	})
})

describe('the editor plays its strings, so the microphone is closed', () => {
	async function openEditor(wrapper: ReturnType<typeof open>['wrapper']) {
		await wrapper.find('.tuning-button').trigger('click')
		const press = async (name: string) => {
			const buttons = [...document.querySelectorAll<HTMLElement>('[role=dialog] button')]
			buttons.find((b) => (b.getAttribute('aria-label') ?? b.textContent)?.trim() === name)?.click()
			await nextTick()
		}
		await press('New')
		return press
	}
	const sounding = () => audio.tones.filter((tone) => tone.playing).length

	it('opened while tuning, it stops the tuner', async () => {
		const { wrapper, start, main } = open()
		await start()
		await openEditor(wrapper)
		expect(main().text()).toBe('Start')
	})

	it('opened while the device is still asking, the microphone closes as soon as it opens', async () => {
		let allow = () => {}
		const { getUserMedia } = navigator.mediaDevices
		navigator.mediaDevices.getUserMedia = async (wanted) => {
			await new Promise<void>((ok) => (allow = ok))
			return getUserMedia.call(navigator.mediaDevices, wanted)
		}
		const { wrapper, start, main, run } = open()
		await start()
		await openEditor(wrapper)
		allow()
		await run(100)
		expect(main().text()).toBe('Start')
	})

	it('a string of the main screen stops, so that there is one at a time', async () => {
		const { wrapper, key } = open()
		await key(5).trigger('click')
		const press = await openEditor(wrapper)
		expect(sounding()).toBe(0)
		await press('Hear string 6')
		expect(sounding()).toBe(1)
	})
})

describe('what a screen reader hears', () => {
	it('in chromatic, which note it is, and each new one', async () => {
		selectTuning('chromatic')
		const { wrapper, start, run } = open()
		await start()
		const said = () => wrapper.find('.readout__said').text()
		instrument.pluck(146.832 * 2 ** (-20 / 1200))
		await run(900)
		expect(said()).toBe('D3. Tune up')
		expect(wrapper.find('.string-key[aria-current=true]').text()).toBe('D')
		instrument.pluck(195.998 * 2 ** (-20 / 1200))
		await run(1200)
		expect(said()).toBe('G3. Tune up')
	})

	it('the string and the advice once each, not every cent', async () => {
		const { start, pluck, run, wrapper } = open()
		const said: string[] = []
		const status = wrapper.find('[role=status]').element
		const listen = new MutationObserver(() => said.push(status.textContent?.trim() ?? ''))
		listen.observe(status, { childList: true, characterData: true, subtree: true })
		await start()
		pluck(1, -20)
		await run(1500)
		listen.disconnect()
		expect(said.filter((text, i) => text !== said[i - 1])).toEqual([
			'Pluck a string. Any string, in any order',
			'Tune up. String 5',
		])
		expect(wrapper.find('.readout__cents').element.closest('[role=status]')).toBeNull()
	})
})

describe('the bar at the bottom', () => {
	it('names the tuning, and the capo beside it', async () => {
		const { wrapper } = open()
		const pick = wrapper.find('.tuning-button')
		expect(pick.text()).toBe('Standard')
		setSetting('capo', 2)
		await nextTick()
		expect(pick.text()).toBe('Standard, capo\u00a02')
		selectTuning('chromatic')
		await nextTick()
		expect(pick.text()).toBe('Chromatic')
	})

	it('has one main key: Start, then Stop', async () => {
		const { main, start, text } = open()
		expect(main().text()).toBe('Start')
		await start()
		expect(main().attributes('aria-label')).toBe('Stop')
		await main().trigger('click')
		expect(text()).toContain('Ready to tune')
		expect(main().text()).toBe('Start')
	})

	it('opens the tunings and the settings', async () => {
		const { wrapper } = open()
		await wrapper.find('.tuning-button').trigger('click')
		expect(document.querySelector('[role=dialog] h2')?.textContent).toBe('Tunings')
		document
			.querySelector('[role=dialog]')
			?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
		await nextTick()
		await wrapper.find('button[aria-label=Settings]').trigger('click')
		const titles = [...document.querySelectorAll('[role=dialog] h2')].map((h) => h.textContent)
		expect(titles).toContain('Settings')
	})
})
