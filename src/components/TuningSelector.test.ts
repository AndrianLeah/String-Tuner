// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { useConfig } from '../composables/useConfig'
import { useSettings } from '../composables/useSettings'
import { stringAt } from '../data/ownTuning'
import { i18n, showLanguage } from '../i18n'
import TuningSelector from './TuningSelector.vue'

const { config, activeTuning, selectTuning, saveTuning, deleteCustomTuning } = useConfig()
const { setSetting } = useSettings()

function open() {
	const wrapper = mount(TuningSelector, { global: { plugins: [i18n] }, attachTo: document.body })
	return {
		wrapper,
		rows: () =>
			wrapper.findAll('.ui-list-row').map((row) => row.find('.ui-list-row__title').text()),
		row: (name: string) =>
			wrapper
				.findAll('.ui-list-row')
				.find((row) => row.find('.ui-list-row__title').text() === name)!,
		headings: () => wrapper.findAll('h3').map((h) => h.text()),
		tab: (name: string) =>
			wrapper
				.findAll('[role=radio]')
				.find((radio) => radio.text() === name)!
				.trigger('click'),
		search: (words: string) => wrapper.find('input').setValue(words),
	}
}
const own = (name: string, category: 'guitar' | 'bass' = 'guitar') =>
	saveTuning({ name, category, tuning: [stringAt(38), stringAt(45, -4)] })

enableAutoUnmount(afterEach)
beforeEach(() => {
	vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
	i18n.global.locale.value = 'en'
	setSetting('noteNames', 'letters')
	setSetting('capo', 0)
	setSetting('referencePitch', 440)
	selectTuning('std6')
})
afterEach(() => {
	for (const { id } of config.value.customTunings) deleteCustomTuning(id)
	document.body.innerHTML = ''
	vi.useRealTimers()
})

describe('chromatic', () => {
	it('is the first ready-made row for every instrument, and is remembered', async () => {
		const { rows, tab, row, wrapper } = open()
		for (const name of ['Guitar', 'Ukulele', 'Bass', 'Violin']) {
			await tab(name)
			expect(rows()[0]).toBe('Chromatic')
			expect(row('Chromatic').text()).toContain('Any note')
		}
		await row('Chromatic').find('button').trigger('click')
		expect(activeTuning.value.id).toBe('chromatic')
		expect(row('Chromatic').find('button').attributes('aria-current')).toBe('true')
		wrapper.unmount()
	})
})

describe('own tunings', () => {
	it('come first, with a heading; with none there are no headings', async () => {
		expect(open().headings()).toEqual([])
		own('Mine')
		const { headings, rows } = open()
		expect(headings()).toEqual(['Your tunings', 'All tunings'])
		expect(rows().slice(0, 3)).toEqual(['Mine', 'Chromatic', 'Standard'])
	})

	it('are only in the tab of their instrument', async () => {
		own('Low and heavy', 'bass')
		const { rows, tab, headings } = open()
		expect(rows()).not.toContain('Low and heavy')
		expect(headings()).toEqual([])
		await tab('Bass')
		expect(rows()[0]).toBe('Low and heavy')
	})

	it('have a pencil that opens the editor and does not choose; nothing deletes at once', async () => {
		const id = own('Mine')
		const { row, wrapper } = open()
		const pencil = row('Mine').find('.ui-list-row__action button')
		expect(pencil.attributes('aria-label')).toBe('Edit Mine')
		await pencil.trigger('click')
		expect(wrapper.emitted('edit')?.[0]).toEqual([expect.objectContaining({ name: 'Mine' }), id])
		expect(activeTuning.value.id).toBe('std6')
		expect(row('Standard').find('.ui-list-row__action').exists()).toBe(false)
	})
})

describe('New', () => {
	const draftOf = (wrapper: ReturnType<typeof open>['wrapper']) =>
		wrapper.emitted('edit')?.at(-1)?.[0] as { name: string; category: string; tuning: object[] }
	const press = (wrapper: ReturnType<typeof open>['wrapper']) =>
		wrapper.find('.ui-button').trigger('click')

	it('starts from the tuning in use, as it is written: no capo, A4 = 440', async () => {
		selectTuning('dropd')
		setSetting('capo', 3)
		setSetting('referencePitch', 432)
		const { wrapper } = open()
		await press(wrapper)
		const draft = draftOf(wrapper)
		expect(draft).toMatchObject({ name: '', category: 'guitar' })
		expect(draft.tuning[0]).toMatchObject({ note: 'D', octave: 2 })
		expect((draft.tuning[1] as { frequency: number }).frequency).toBeCloseTo(110, 5)
		expect(wrapper.emitted('edit')?.[0]).toHaveLength(1) // no id: a new one
	})

	it('from the first of this instrument, when the one in use is another’s or chromatic', async () => {
		const { wrapper, tab } = open()
		await tab('Violin')
		await press(wrapper)
		expect(draftOf(wrapper)).toMatchObject({ category: 'violin' })
		expect(draftOf(wrapper).tuning).toHaveLength(4)
		selectTuning('chromatic')
		await tab('Guitar')
		await press(wrapper)
		expect(draftOf(wrapper).tuning).toHaveLength(6)
	})
})

describe('search', () => {
	it('finds by name and by notes, own tunings too, without headings', async () => {
		own('Drop my way')
		const { search, rows, headings } = open()
		await search('drop')
		expect(rows()).toEqual(expect.arrayContaining(['Drop my way', 'Drop D', 'Drop C']))
		expect(rows()).not.toContain('Standard')
		expect(headings()).toEqual([])
		await search('d a d')
		expect(rows()).toContain('Drop D')
		expect(rows()).not.toContain('Standard')
	})

	it('reads the notes as they are written on the screen', async () => {
		setSetting('noteNames', 'solfege')
		const { search, rows, row } = open()
		expect(row('Standard').text()).toContain('Mi2 La2 Re3 Sol3 Si3 Mi4')
		await search('re la')
		expect(rows()).toContain('Drop D')
		expect(rows()).not.toContain('Standard')
		await search('mi♭')
		expect(rows()).toContain('Half Step Down')
	})

	it('says when there is nothing, and starts over with another instrument', async () => {
		const { search, wrapper, tab, rows } = open()
		await search('banjo')
		expect(wrapper.text()).toContain('No tunings found')
		await tab('Bass')
		expect(rows().length).toBeGreaterThan(1)
	})

	it('chromatic answers to its name, not to every note', async () => {
		const { search, rows } = open()
		await search('chrom')
		expect(rows()).toEqual(['Chromatic'])
		await search('g')
		expect(rows()).not.toContain('Chromatic')
	})
})

it('choosing shows the check, then the list goes away', async () => {
	const { row, wrapper } = open()
	await row('Drop D').find('button').trigger('click')
	expect(activeTuning.value.id).toBe('dropd')
	expect(row('Drop D').find('.ui-mark').exists()).toBe(true)
	expect(wrapper.emitted('close')).toBeUndefined()
	vi.advanceTimersByTime(400)
	expect(wrapper.emitted('close')).toHaveLength(1)
})

it('says how many strings, one or more, in the language of the app', async () => {
	saveTuning({ name: 'One', category: 'guitar', tuning: [stringAt(38)] })
	const { row } = open()
	const meta = (name: string) => row(name).find('.ui-list-row__meta').text()
	expect([meta('One'), meta('Standard')]).toEqual(['1 string', '6 strings'])
	await showLanguage('it')
	await nextTick()
	expect([meta('One'), meta('Standard')]).toEqual(['1 corda', '6 corde'])
})
