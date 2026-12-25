// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { useConfig } from '../composables/useConfig'
import { useSettings } from '../composables/useSettings'
import { encodeTuning, stringAt, type OwnTuning } from '../data/ownTuning'
import { i18n } from '../i18n'
import { shareLink } from '../services/share'
import { installFakeAudio, VirtualInstrument } from '../test/virtualInstrument'
import GuitarTuner from './GuitarTuner.vue'
import TuningEditor from './TuningEditor.vue'

const { config, activeTuning, selectTuning, saveTuning, deleteCustomTuning } = useConfig()
const { setSetting } = useSettings()
/** D2 A2 D3 */
const MINE: OwnTuning = {
	name: 'My way',
	category: 'guitar',
	tuning: [stringAt(38), stringAt(45), stringAt(50)],
}

function open(props: { draft?: OwnTuning; id?: string } = {}) {
	const wrapper = mount(TuningEditor, {
		global: { plugins: [i18n] },
		props: { draft: MINE, ...props },
		attachTo: document.body,
	})
	const values = () => wrapper.findAll('.editor-string [role=spinbutton]').map((v) => v.text())
	return {
		wrapper,
		values,
		/** Press − or + of a string, from the thickest */
		step: (string: number, way: -1 | 1) =>
			wrapper
				.findAll('.editor-string')
				[string].findAll('.ui-stepper button')
				[way < 0 ? 0 : 1].trigger('click'),
		count: (way: -1 | 1) =>
			wrapper.findAll('.editor-count button')[way < 0 ? 0 : 1].trigger('click'),
		fine: () => wrapper.findAll('[role=radio]')[1].trigger('click'),
		button: (text: string) => wrapper.findAll('button').find((b) => b.text() === text)!,
		key: (label: string) => wrapper.find(`button[aria-label="${label}"]`),
		question: () => wrapper.find('[role=alertdialog]'),
	}
}
const saved = () => config.value.customTunings.at(-1)

let audio: ReturnType<typeof installFakeAudio>
enableAutoUnmount(afterEach)
beforeEach(() => {
	vi.useFakeTimers({
		toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance', 'Date'],
	})
	vi.spyOn(console, 'log').mockImplementation(() => {})
	audio = installFakeAudio(new VirtualInstrument())
	i18n.global.locale.value = 'en'
	setSetting('referencePitch', 440)
	setSetting('noteNames', 'letters')
	selectTuning('std6')
})
afterEach(() => {
	for (const { id } of config.value.customTunings) deleteCustomTuning(id)
	document.body.innerHTML = ''
	history.replaceState(null, '', '/')
	vi.useRealTimers()
	vi.unstubAllGlobals()
	vi.restoreAllMocks()
})

describe('the strings', () => {
	it('move by a semitone, and by a cent under Fine, up to 50', async () => {
		const { values, step, fine, wrapper } = open()
		expect(values()).toEqual(['D2', 'A2', 'D3'])
		await step(0, 1)
		await step(2, -1)
		expect(values()).toEqual(['D♯2', 'A2', 'C♯3'])
		await fine()
		expect(values()).toEqual(['0', '0', '0'])
		await step(1, 1)
		await step(2, -1)
		expect(values()).toEqual(['0', '+1', '−1'])
		const cents = wrapper.findAll('.editor-string [role=spinbutton]')[1]
		await cents.trigger('keydown', { key: 'End' })
		expect(values()[1]).toBe('+50')
		expect(wrapper.findAll('.editor-string')[1].text()).toContain('113.2 Hz')
	})

	it('are from 1 to 8: a new one goes on the thick side, a fourth below', async () => {
		const { values, count, wrapper } = open()
		await count(1)
		expect(values()).toEqual(['A1', 'D2', 'A2', 'D3'])
		expect(wrapper.find('.editor-count [role=spinbutton]').text()).toBe('4 strings')
		for (let i = 0; i < 6; i++) await count(1)
		expect(values()).toHaveLength(8)
		for (let i = 0; i < 9; i++) await count(-1)
		expect(values()).toEqual(['D3'])
		expect(wrapper.find('.editor-count [role=spinbutton]').text()).toBe('1 string')
	})

	it('play with their cents and the A4 of the settings, follow the change, and stop at the end', async () => {
		setSetting('referencePitch', 432)
		const { key, step, fine, wrapper } = open()
		const hear = key('Hear string 2')
		await hear.trigger('click')
		expect(hear.attributes('aria-pressed')).toBe('true')
		expect(audio.tones[0].frequency.value).toBeCloseTo(108, 5)
		await fine()
		await step(1, 1)
		expect(audio.tones.at(-1)?.frequency.value).toBeCloseTo(108 * 2 ** (1 / 1200), 5)
		expect(audio.tones.filter((tone) => tone.playing)).toHaveLength(1)
		wrapper.unmount()
		expect(audio.tones.some((tone) => tone.playing)).toBe(false)
	})
})

describe('saving', () => {
	it('keeps the tuning as it is on the screen', async () => {
		const { wrapper, step, button } = open()
		await wrapper.find('input').setValue('  Low one ')
		await step(0, -1)
		await button('Save').trigger('click')
		expect(saved()).toMatchObject({ name: 'Low one', category: 'guitar', strings: 3 })
		expect(saved()?.tuning[0]).toMatchObject({ note: 'C#', octave: 2 })
		expect(wrapper.emitted('saved')).toEqual([[saved()?.id]])
	})

	it('without a name it is "My tuning"', async () => {
		const { wrapper, button } = open({ draft: { ...MINE, name: '' } })
		expect(wrapper.find('input').attributes('placeholder')).toBe('My tuning')
		await button('Save').trigger('click')
		expect(saved()?.name).toBe('My tuning')
	})

	it('one that was there already is changed, not copied', async () => {
		const id = saveTuning(MINE)
		const { step, button, wrapper } = open({ id })
		expect(wrapper.find('h2').text()).toBe('Edit tuning')
		await step(0, 1)
		await button('Save').trigger('click')
		expect(config.value.customTunings).toHaveLength(1)
		expect(saved()?.tuning[0].note).toBe('D#')
	})
})

describe('closing', () => {
	const ways: [string, (o: ReturnType<typeof open>) => Promise<void>][] = [
		['the X', ({ key }) => key('Close').trigger('click')],
		[
			'Escape',
			({ wrapper }) => wrapper.find('[role=dialog]').trigger('keydown', { key: 'Escape' }),
		],
		['a tap outside', ({ wrapper }) => wrapper.find('.ui-sheet').trigger('click')],
	]

	it.each(ways)('with %s: without changes it just closes', async (_, close) => {
		const editor = open()
		await close(editor)
		expect(editor.question().exists()).toBe(false)
		expect(editor.wrapper.emitted('close')).toHaveLength(1)
	})

	it.each(ways)('with %s: with changes it asks to save or discard', async (_, close) => {
		const editor = open()
		await editor.step(0, 1)
		await close(editor)
		expect(editor.wrapper.emitted('close')).toBeUndefined()
		expect(editor.question().text()).toContain('Save your changes?')
		expect(editor.question().text()).toContain('You changed “My way”.')
		await editor.button('Discard').trigger('click')
		expect(editor.wrapper.emitted('close')).toHaveLength(1)
		expect(config.value.customTunings).toHaveLength(0)
	})

	it('a change taken back is no change; Escape on the question goes back to the editor', async () => {
		const editor = open()
		await editor.step(0, 1)
		await editor.key('Close').trigger('click')
		await editor.question().trigger('keydown', { key: 'Escape' })
		await nextTick()
		expect(editor.question().exists()).toBe(false)
		expect(editor.wrapper.emitted('close')).toBeUndefined()
		await editor.step(0, -1)
		await editor.key('Close').trigger('click')
		expect(editor.wrapper.emitted('close')).toHaveLength(1)
	})
})

it('leaving the page with changes asks too; without, it does not', async () => {
	const leave = () => {
		const event = new Event('beforeunload', { cancelable: true })
		window.dispatchEvent(event)
		return event.defaultPrevented
	}
	const { step, wrapper } = open()
	expect(leave()).toBe(false)
	await step(0, 1)
	expect(leave()).toBe(true)
	await step(0, -1)
	expect(leave()).toBe(false)
	await step(0, 1)
	wrapper.unmount()
	expect(leave()).toBe(false)
})

describe('deleting', () => {
	it('asks first; Keep keeps', async () => {
		const id = saveTuning(MINE)
		const { key, question, button, wrapper } = open({ id })
		await key('Delete').trigger('click')
		expect(question().text()).toContain('“My way” cannot be brought back.')
		await button('Keep').trigger('click')
		expect(config.value.customTunings).toHaveLength(1)
		expect(wrapper.emitted('deleted')).toBeUndefined()
	})

	it('the one in use: back to Standard', async () => {
		const id = saveTuning(MINE)
		selectTuning(id)
		const { key, button, wrapper } = open({ id })
		await key('Delete').trigger('click')
		await button('Delete').trigger('click')
		expect(activeTuning.value.id).toBe('std6')
		expect(wrapper.emitted('deleted')).toHaveLength(1)
	})

	it('a new one has nothing to delete', () => {
		expect(open().key('Delete').exists()).toBe(false)
	})
})

describe('sharing', () => {
	const screen = async () => {
		const wrapper = mount(GuitarTuner, { global: { plugins: [i18n] }, attachTo: document.body })
		await nextTick()
		const dialog = () => document.querySelector<HTMLElement>('[role=dialog]')
		return { wrapper, dialog }
	}

	it('a link opens the same tuning in the editor, not saved yet', async () => {
		const writeText = vi.fn(async () => {})
		Object.assign(navigator, { clipboard: { writeText } })
		const id = saveTuning(MINE)
		const { key, wrapper } = open({ id })
		await key('Share').trigger('click')
		await vi.advanceTimersByTimeAsync(0)
		expect(writeText).toHaveBeenCalledWith(shareLink(MINE))
		expect(wrapper.find('.editor-notice').text()).toBe('Link copied')
		await vi.advanceTimersByTimeAsync(2100)
		expect(wrapper.find('.editor-notice').text()).toBe('')
		wrapper.unmount()
		deleteCustomTuning(id)

		history.replaceState(null, '', new URL(shareLink(MINE)).hash)
		const { dialog } = await screen()
		expect(dialog()?.querySelector('h2')?.textContent).toBe('New tuning')
		expect(dialog()?.querySelector('input')?.value).toBe('My way')
		expect(location.hash).toBe('')
		expect(config.value.customTunings).toHaveLength(0)
	})

	it('a broken link opens the app as usual, and the address is cleaned', async () => {
		history.replaceState(null, '', '/#tuning=nothing-good')
		const { dialog, wrapper } = await screen()
		expect(dialog()).toBeNull()
		expect(wrapper.text()).toContain('Ready to tune')
		expect(location.hash).toBe('')
	})

	it('a link opened while tuning stops the tuner first, and saving it chooses it', async () => {
		const { wrapper, dialog } = await screen()
		await wrapper.find('.start-key').trigger('click')
		await vi.advanceTimersByTimeAsync(150)
		expect(wrapper.text()).toContain('Pluck a string')
		history.replaceState(null, '', `#tuning=${encodeTuning(MINE)}`)
		window.dispatchEvent(new Event('hashchange'))
		await nextTick()
		expect(wrapper.text()).toContain('Ready to tune')
		const save = [...dialog()!.querySelectorAll('button')].find(
			(b) => b.textContent?.trim() === 'Save',
		)
		save?.click()
		await nextTick()
		expect(activeTuning.value.name).toBe('My way')
		expect(wrapper.find('.tuning-button').text()).toBe('My way')
	})

	describe('a second link while the editor is open', () => {
		const SECOND: OwnTuning = {
			name: 'Second',
			category: 'bass',
			tuning: [stringAt(28), stringAt(33)],
		}
		async function follow(tuning: OwnTuning) {
			history.replaceState(null, '', `#tuning=${encodeTuning(tuning)}`)
			window.dispatchEvent(new Event('hashchange'))
			await nextTick()
			await nextTick()
		}
		const button = (text: string) =>
			[...document.querySelectorAll<HTMLElement>('[role=dialog] button, [role=alertdialog] button')]
				.reverse()
				.find((b) => b.textContent?.trim() === text)
		const fields = () => [...document.querySelectorAll<HTMLInputElement>('.tuning-editor input')]
		/** What the editor on the screen is about */
		const shown = () => fields().at(-1)?.value
		const strings = () => document.querySelectorAll('.tuning-editor .editor-string').length

		it('is shown in place of the first', async () => {
			await screen()
			await follow(MINE)
			await follow(SECOND)
			expect(shown()).toBe('Second')
			expect(strings()).toBe(2)
			button('Save')?.click()
			await nextTick()
			expect(saved()).toMatchObject({ name: 'Second', category: 'bass', strings: 2 })
		})

		it('waits for the answer when there are changes: discard them, or save them first', async () => {
			for (const answer of ['Discard', 'Save']) {
				const { wrapper } = await screen()
				await follow(MINE)
				fields()[0].value = 'Changed'
				fields()[0].dispatchEvent(new Event('input'))
				await nextTick()
				await follow(SECOND)
				expect(document.querySelector('[role=alertdialog]')?.textContent).toContain('“Changed”')
				expect(shown()).toBe('Changed')
				button(answer)?.click()
				await nextTick()
				await nextTick()
				expect(shown()).toBe('Second')
				expect(config.value.customTunings.map((t) => t.name)).toEqual(
					answer === 'Save' ? ['Changed'] : [],
				)
				wrapper.unmount()
			}
		})
	})
})
