// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it } from 'vitest'
import { CHROMATIC, PRESET_TUNINGS, type TuningPreset } from '../data/tunings'
import { i18n } from '../i18n'
import StringKeys from './StringKeys.vue'

const preset = (id: string) => PRESET_TUNINGS.find((t) => t.id === id) as TuningPreset
const keys = (props: Partial<InstanceType<typeof StringKeys>['$props']> = {}) =>
	mount(StringKeys, {
		global: { plugins: [i18n] },
		props: {
			tuning: preset('std6'),
			names: 'letters',
			current: null,
			locked: null,
			playing: null,
			tuned: new Set<number>(),
			hint: null,
			listening: true,
			...props,
		},
	})
const shown = (wrapper: ReturnType<typeof keys>) =>
	wrapper.findAll('.string-key').map((key) => key.text())

beforeEach(() => void (i18n.global.locale.value = 'en'))

it('has the thickest string on the left: E A D G B E', () => {
	expect(shown(keys())).toEqual(['E', 'A', 'D', 'G', 'B', 'E'])
	expect(shown(keys({ tuning: preset('uke_std') }))).toEqual(['G', 'C', 'E', 'A'])
})

it('names each string by its number and its note', () => {
	const labels = keys({ tuning: preset('hstep6') })
		.findAll('button')
		.map((key) => key.attributes('aria-label'))
	expect(labels[0]).toBe('String 6, E♭')
	expect(labels[5]).toBe('String 1, E♭')
})

it('draws ♯ and ♭ itself, the font does not have them', () => {
	const wrapper = keys({ tuning: preset('hstep6'), names: 'solfege' })
	expect(shown(wrapper)[0]).toBe('Mi')
	expect(wrapper.findAll('.string-key')[0].find('.ui-mark').exists()).toBe(true)
	expect(keys().find('.string-key .ui-mark').exists()).toBe(false)
})

describe('while listening', () => {
	it('shows the string that sounds, off or in tune, and the ones done', () => {
		const wrapper = keys({ current: 1, hint: 'too-low', tuned: new Set([0]) })
		const [low, a, d] = wrapper.findAll('.string-key')
		expect(low.classes()).toContain('is-tuned')
		expect(a.classes()).toEqual(expect.arrayContaining(['is-on', 'is-off']))
		expect(d.classes()).toEqual(['string-key'])
		const inTune = keys({ current: 1, hint: 'in-range' }).findAll('.string-key')[1]
		expect(inTune.classes()).toEqual(expect.arrayContaining(['is-on', 'is-tuned']))
	})

	it('a tuned string that went off again is orange, not green', () => {
		const key = keys({ current: 1, hint: 'too-low', tuned: new Set([1]) }).findAll('.string-key')[1]
		expect(key.classes()).toContain('is-off')
		expect(key.classes()).not.toContain('is-tuned')
	})

	it('asks for the string pressed; the locked one has a lock and is pressed', async () => {
		const wrapper = keys({ current: 2, locked: 2 })
		await wrapper.findAll('button')[4].trigger('click')
		expect(wrapper.emitted('press')).toEqual([[4]])
		const [d, g] = [wrapper.findAll('button')[2], wrapper.findAll('button')[3]]
		expect(d.attributes('aria-pressed')).toBe('true')
		expect(d.find('.string-key__picture').exists()).toBe(true)
		expect(g.attributes('aria-pressed')).toBe('false')
		expect(g.find('.string-key__picture').exists()).toBe(false)
	})
})

it('all in tune: every lamp is green and no string stands out', () => {
	const wrapper = keys({ current: 5, tuned: new Set([0, 1, 2, 3, 4, 5]), complete: true })
	expect(wrapper.findAll('.string-key.is-tuned')).toHaveLength(6)
	expect(wrapper.find('.string-key.is-on').exists()).toBe(false)
})

it('before Start, the string that plays is pressed and has a speaker', () => {
	const [e, a] = keys({ listening: false, playing: 0 }).findAll('button')
	expect(e.attributes('aria-pressed')).toBe('true')
	expect(e.find('.string-key__picture').exists()).toBe(true)
	expect(e.classes()).toContain('is-on')
	expect(a.attributes('aria-pressed')).toBe('false')
})

describe('chromatic', () => {
	const A4 = 46
	it('has the notes around A4 before any note', () => {
		const wrapper = keys({ tuning: CHROMATIC, listening: false })
		expect(shown(wrapper)).toEqual(['G', 'G', 'A', 'A', 'B'])
		expect(wrapper.findAll('button').map((key) => key.attributes('aria-label'))).toEqual([
			'G4',
			'G♯4',
			'A4',
			'A♯4',
			'B4',
		])
	})

	it('keeps the nearest note in the middle, and its keys are not buttons while listening', () => {
		const wrapper = keys({ tuning: CHROMATIC, current: A4 + 3, hint: 'too-low' })
		expect(shown(wrapper)).toEqual(['A', 'B', 'C', 'C', 'D'])
		expect(wrapper.findAll('.string-key')[2].classes()).toContain('is-on')
		expect(wrapper.findAll('button')).toHaveLength(0)
	})

	it('has five keys at the ends too', () => {
		const low = keys({ tuning: CHROMATIC, current: 0, hint: 'too-low' })
		expect(shown(low)).toEqual(['B', 'C', 'C', 'D', 'D'])
		expect(low.findAll('.string-key')[0].classes()).toContain('is-on')
		expect(shown(keys({ tuning: CHROMATIC, current: CHROMATIC.strings - 1 }))).toHaveLength(5)
	})

	it('plays the note pressed, by its place in the tuning', async () => {
		const wrapper = keys({ tuning: CHROMATIC, listening: false })
		await wrapper.findAll('button')[0].trigger('click')
		expect(wrapper.emitted('press')).toEqual([[A4 - 2]])
	})
})
