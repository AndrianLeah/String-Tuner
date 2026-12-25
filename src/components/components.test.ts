// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { useSettings } from '../composables/useSettings'
import { PRESET_TUNINGS, type TuningPreset } from '../data/tunings'
import { i18n } from '../i18n'
import { installFakeAudio, VirtualInstrument } from '../test/virtualInstrument'
import { ACCEPT_CENTS } from '../tuner/engine'
import CentsMeter from './CentsMeter.vue'
import GuitarTuner from './GuitarTuner.vue'
import SettingsMenu from './SettingsMenu.vue'
import StringChips from './StringChips.vue'
import TuningSelector from './TuningSelector.vue'

const preset = (id: string) => PRESET_TUNINGS.find((t) => t.id === id) as TuningPreset

describe('StringChips', () => {
	const chips = (tuning: TuningPreset, props = {}) =>
		mount(StringChips, {
			props: {
				tuning,
				isListening: true,
				tunedStrings: new Set<number>(),
				stringIndex: 0,
				lockedIndex: null,
				...props,
			},
		}).findAll('.string-chip')

	it('shows the thinnest string first, numbered 1 as on a guitar', () => {
		const shown = chips(preset('std6')).map(
			(c) =>
				c.find('.chip-num').text() + c.find('.chip-note').text() + c.find('.chip-octave').text(),
		)
		expect(shown).toEqual(['1E4', '2B3', '3G3', '4D3', '5A2', '6E2'])
	})

	it('numbers a re-entrant ukulele from A (1) to the high G (4)', () => {
		const shown = chips(preset('uke_std')).map(
			(c) => c.find('.chip-num').text() + c.find('.chip-note').text(),
		)
		expect(shown).toEqual(['1A', '2E', '3C', '4G'])
	})

	it('shows every chip green with a check once all strings are in tune, the last one too', () => {
		const all = chips(preset('std6'), {
			tunedStrings: new Set([0, 1, 2, 3, 4, 5]),
			stringIndex: 5,
		})
		expect(all.every((c) => c.classes().includes('tuned'))).toBe(true)
		expect(all.some((c) => c.classes().includes('current'))).toBe(false)
		expect(all.every((c) => c.find('.chip-check').exists())).toBe(true)
	})

	it('puts one sliding cursor on the string being read, none before the first pluck', () => {
		const mountChips = (props = {}) =>
			mount(StringChips, {
				props: {
					tuning: preset('std6'),
					isListening: true,
					tunedStrings: new Set<number>(),
					stringIndex: 1,
					lockedIndex: null,
					...props,
				},
			})
		const cursor = mountChips().findAll('.chip-cursor')
		expect(cursor).toHaveLength(1)
		expect(cursor[0].attributes('style')).toContain('--index: 4') // A2 is the 5th chip
		expect(mountChips({ stringIndex: null }).find('.chip-cursor').exists()).toBe(false)
		expect(mountChips({ isListening: false }).find('.chip-cursor').exists()).toBe(false)
	})

	it('shows a lock in place of the check on the locked string, tuned or not', () => {
		const all = chips(preset('std6'), {
			tunedStrings: new Set([0, 2]),
			stringIndex: 2,
			lockedIndex: 2,
		})
		const [d3, e2] = [all[3], all[5]]
		expect(d3.find('.chip-lock').exists()).toBe(true)
		expect(d3.findAll('.ui-icon')).toHaveLength(1)
		expect(d3.attributes('aria-pressed')).toBe('true')
		expect(e2.find('.chip-lock').exists()).toBe(false)
		expect(e2.find('.chip-check').exists()).toBe(true)
		expect(e2.attributes('aria-pressed')).toBe('false')
	})

	it('marks the strings read and tuned, and asks to lock by position in the tuning', async () => {
		const wrapper = mount(StringChips, {
			props: {
				tuning: preset('std6'),
				isListening: true,
				tunedStrings: new Set([0]),
				stringIndex: 1,
				lockedIndex: null,
			},
		})
		const all = wrapper.findAll('.string-chip')
		expect(all[5].classes()).toContain('tuned') // low E, index 0
		expect(all[4].classes()).toContain('current') // A, index 1
		await all[0].trigger('click') // high E
		expect(wrapper.emitted('lock')).toEqual([[5]])
	})
})

describe('GuitarTuner', () => {
	beforeEach(() => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance', 'Date'] })
		vi.spyOn(console, 'log').mockImplementation(() => {})
		i18n.global.locale.value = 'en'
	})
	afterEach(() => {
		vi.useRealTimers()
		vi.unstubAllGlobals()
		vi.restoreAllMocks()
	})

	it('asks for any string, reads the one plucked, and locks one with a tap', async () => {
		const guitar = preset('std6')
		const instrument = new VirtualInstrument()
		installFakeAudio(instrument)
		const wrapper = mount(GuitarTuner, {
			global: { plugins: [i18n] },
			attachTo: document.body,
		})
		await wrapper.find('.controls .ui-button').trigger('click')
		await vi.advanceTimersByTimeAsync(100)
		expect(wrapper.find('.readout').text()).toContain('Pluck a string')
		expect(wrapper.find('.readout').text()).toContain('Any string, in any order')

		instrument.pluck(guitar.tuning[4].frequency * 2 ** (-20 / 1200))
		await vi.advanceTimersByTimeAsync(700)
		expect(wrapper.find('.readout').text()).toContain('String 2')
		expect(wrapper.find('.readout').text()).toContain('Tune up')

		await wrapper.findAll('.string-chip')[3].trigger('click')
		expect(wrapper.findAll('.string-chip')[3].attributes('aria-pressed')).toBe('true')
		expect(wrapper.find('.readout').text()).toContain('String 4')
		wrapper.unmount()
	})
})

describe('CentsMeter', () => {
	it("draws the green band over the engine's in-tune window (1¢ = 1% of the ±50¢ track)", () => {
		const band = mount(CentsMeter, { props: { needlePercent: 50, status: 'idle' } }).find(
			'.meter-range',
		)
		const style = band.attributes('style') ?? ''
		expect(style).toContain(`left: ${50 - ACCEPT_CENTS}%`)
		expect(style).toContain(`width: ${2 * ACCEPT_CENTS}%`)
	})
})

describe('TuningSelector', () => {
	beforeEach(() => {
		i18n.global.locale.value = 'en'
	})

	it('says how many strings in the chosen language', async () => {
		i18n.global.locale.value = 'it'
		const wrapper = mount(TuningSelector, { global: { plugins: [i18n] } })
		await nextTick()
		expect(wrapper.find('.card-strings').text()).toBe('6 corde')
	})
})

describe('SettingsMenu', () => {
	const { settings, setSetting } = useSettings()
	const open = () => mount(SettingsMenu, { global: { plugins: [i18n] }, attachTo: document.body })
	const savedPitch = () =>
		JSON.parse(localStorage.getItem('string-tuner-settings') ?? '{}').referencePitch

	beforeEach(() => {
		i18n.global.locale.value = 'en'
		setSetting('referencePitch', 440)
	})

	it('shows the reference pitch, A4 = 440 Hz, as a spin button from 400 to 480 Hz', () => {
		const menu = open()
		const pitch = menu.find('[role=spinbutton]')
		expect(pitch.attributes()).toMatchObject({
			'aria-label': 'Reference pitch',
			'aria-valuenow': '440',
			'aria-valuemin': '400',
			'aria-valuemax': '480',
			'aria-valuetext': 'A4 = 440 Hz',
		})
		expect(pitch.text()).toBe('A4 = 440 Hz')
		menu.unmount()
	})

	it('steps it 1 Hz at a time, within 400–480 Hz, and saves it', async () => {
		const menu = open()
		const pitch = menu.find('[role=spinbutton]')
		const raise = menu.find('button[aria-label="Raise by 1 Hz"]')
		const lower = menu.find('button[aria-label="Lower by 1 Hz"]')

		await raise.trigger('click')
		await raise.trigger('click')
		expect(pitch.text()).toBe('A4 = 442 Hz')
		expect(settings.value.referencePitch).toBe(442)
		expect(savedPitch()).toBe(442)

		await pitch.trigger('keydown', { key: 'End' })
		expect(pitch.attributes('aria-valuetext')).toBe('A4 = 480 Hz')
		expect(raise.attributes('disabled')).toBeDefined()

		await pitch.trigger('keydown', { key: 'Home' })
		await lower.trigger('click') // dimmed at 436 Hz
		expect(pitch.text()).toBe('A4 = 400 Hz')
		expect(lower.attributes('disabled')).toBeDefined()
		expect(savedPitch()).toBe(400)
		menu.unmount()
	})

	it('names it in the chosen language', async () => {
		i18n.global.locale.value = 'it'
		const menu = open()
		await nextTick()
		expect(menu.find('[role=spinbutton]').attributes('aria-label')).toBe('Diapason')
		expect(menu.find('button[aria-label="Alza di 1 Hz"]').exists()).toBe(true)
		expect(menu.find('button[aria-label="Abbassa di 1 Hz"]').exists()).toBe(true)
		menu.unmount()
	})
})

describe('language of the page', () => {
	it('follows the language chosen in the settings', async () => {
		i18n.global.locale.value = 'zh'
		await nextTick()
		expect(document.documentElement.lang).toBe('zh')
		i18n.global.locale.value = 'it'
		await nextTick()
		expect(document.documentElement.lang).toBe('it')
	})
})
