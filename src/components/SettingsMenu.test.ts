// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { useSettings } from '../composables/useSettings'
import { i18n } from '../i18n'
import SettingsMenu from './SettingsMenu.vue'

const { settings, setSetting } = useSettings()
const saved = () => JSON.parse(localStorage.getItem('string-tuner-settings') ?? '{}')

function open() {
	const wrapper = mount(SettingsMenu, { global: { plugins: [i18n] }, attachTo: document.body })
	return {
		wrapper,
		group: (label: string) => wrapper.find(`[role=radiogroup][aria-label="${label}"]`),
		choose: (label: string, option: string) =>
			wrapper
				.find(`[role=radiogroup][aria-label="${label}"]`)
				.findAll('[role=radio]')
				.find((radio) => radio.text() === option)!
				.trigger('click'),
		number: (label: string) => wrapper.find(`[role=spinbutton][aria-label="${label}"]`),
		key: (label: string) => wrapper.find(`button[aria-label="${label}"]`),
	}
}

enableAutoUnmount(afterEach)
beforeEach(() => {
	Object.assign(navigator, { vibrate: () => true })
	i18n.global.locale.value = 'en'
	setSetting('language', 'en')
	setSetting('referencePitch', 440)
	setSetting('capo', 0)
	setSetting('view', 'needle')
	setSetting('toleranceCents', 3)
	setSetting('noteNames', 'letters')
	setSetting('vibrate', true)
})
afterEach(() => {
	Reflect.deleteProperty(navigator, 'vibrate')
	vi.useRealTimers()
})

it('has everything, in the order of how often it is used', () => {
	const { wrapper } = open()
	const names = wrapper.findAll('h3, [role=switch]').map((name) => name.text())
	expect(names).toEqual([
		'Panel',
		'In tune within',
		'Reference pitch',
		'Capo',
		'Note names',
		'Vibrate when in tune',
		'Theme',
		'Language',
	])
})

it('shows the three views as small panels', async () => {
	const { group, choose } = open()
	const views = group('Panel').findAll('[role=radio]')
	expect(views.map((view) => view.text())).toEqual(['Needle', 'Strobe', 'Graph'])
	expect(views.every((view) => view.find('canvas').exists())).toBe(true)
	await choose('Panel', 'Strobe')
	expect(settings.value.view).toBe('strobe')
	await nextTick()
	expect(saved().view).toBe('strobe')
})

it('says how close is in tune, and how the notes are called', async () => {
	const { choose } = open()
	await choose('In tune within', '±1 cent')
	await choose('Note names', 'Do Re Mi')
	await nextTick()
	expect(saved()).toMatchObject({ toleranceCents: 1, noteNames: 'solfege' })
	await choose('In tune within', '±5')
	expect(settings.value.toleranceCents).toBe(5)
})

describe('reference pitch', () => {
	it('is a spin button from 400 to 480 Hz', () => {
		const pitch = open().number('Reference pitch')
		expect(pitch.attributes()).toMatchObject({
			'aria-valuenow': '440',
			'aria-valuemin': '400',
			'aria-valuemax': '480',
			'aria-valuetext': 'A4 = 440 Hz',
		})
		expect(pitch.text()).toBe('A4 = 440 Hz')
	})

	it('goes 1 Hz at a time, stops at its limits, and is saved', async () => {
		const { number, key } = open()
		const pitch = number('Reference pitch')
		await key('Raise by 1 Hz').trigger('click')
		await key('Raise by 1 Hz').trigger('click')
		expect(pitch.text()).toBe('A4 = 442 Hz')
		expect(saved().referencePitch).toBe(442)
		await pitch.trigger('keydown', { key: 'End' })
		expect(pitch.text()).toBe('A4 = 480 Hz')
		expect(key('Raise by 1 Hz').attributes('disabled')).toBeDefined()
		await pitch.trigger('keydown', { key: 'Home' })
		expect(pitch.text()).toBe('A4 = 400 Hz')
		expect(key('Lower by 1 Hz').attributes('disabled')).toBeDefined()
	})
})

it('puts the capo on a fret, or takes it off', async () => {
	const { number, key } = open()
	expect(number('Capo').text()).toBe('No capo')
	expect(key('One fret lower').attributes('disabled')).toBeDefined()
	await key('One fret higher').trigger('click')
	expect(number('Capo').text()).toBe('Capo 1')
	await number('Capo').trigger('keydown', { key: 'End' })
	expect(number('Capo').text()).toBe('Capo 12')
	expect(saved().capo).toBe(12)
})

describe('vibration', () => {
	it('can be turned off', async () => {
		const { wrapper } = open()
		const toggle = wrapper.find('[role=switch]')
		expect(toggle.attributes('aria-checked')).toBe('true')
		await toggle.trigger('click')
		await nextTick()
		expect(saved().vibrate).toBe(false)
	})

	it('is not there on a device that cannot', () => {
		Reflect.deleteProperty(navigator, 'vibrate')
		expect(open().wrapper.find('[role=switch]').exists()).toBe(false)
	})
})

it('changes the theme at once', async () => {
	setSetting('theme', 'dark')
	const { choose } = open()
	await choose('Theme', 'Light')
	await nextTick()
	expect(document.documentElement.dataset.theme).toBe('light')
	expect(saved().theme).toBe('light')
})

describe('language', () => {
	const rows = (wrapper: ReturnType<typeof open>['wrapper']) =>
		wrapper.findAll('.ui-list-row').map((row) => row.text())

	it('opens the list of the languages, each in its own words, and marks the one in use', async () => {
		const { wrapper, key } = open()
		expect(key('Language: English').text()).toBe('English')
		await key('Language: English').trigger('click')
		expect(rows(wrapper)).toHaveLength(15)
		expect(rows(wrapper).slice(0, 3)).toEqual(['English', 'Italiano', 'Español'])
		expect(rows(wrapper).at(-1)).toBe('繁體中文')
		expect(wrapper.find('[aria-current=true]').text()).toBe('English')
	})

	it('speaks the one chosen at once, then closes the list and not the settings', async () => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
		const { wrapper, key } = open()
		await key('Language: English').trigger('click')
		await wrapper.findAll('.ui-list-row button')[1].trigger('click')
		await vi.waitFor(() => expect(wrapper.find('h2').text()).toBe('Impostazioni'))
		await vi.advanceTimersByTimeAsync(400)
		expect(rows(wrapper)).toEqual([])
		expect(saved().language).toBe('it')
		expect(wrapper.emitted('close')).toBeUndefined()
	})
})
