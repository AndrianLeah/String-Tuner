// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { useSettings } from '../composables/useSettings'
import { i18n } from '../i18n'
import SettingsMenu from './SettingsMenu.vue'
import TuningSelector from './TuningSelector.vue'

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
