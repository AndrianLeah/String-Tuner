// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import UiButton from './UiButton.vue'
import UiIcon from './UiIcon.vue'
import UiListRow from './UiListRow.vue'
import UiSearchField from './UiSearchField.vue'
import UiSegmentedControl from './UiSegmentedControl.vue'
import UiSheet from './UiSheet.vue'
import UiStatusPill from './UiStatusPill.vue'
import UiStepper from './UiStepper.vue'
import UiSurface from './UiSurface.vue'
import { ICONS } from './icons'

describe('UiIcon', () => {
	it('is hidden from screen readers unless it has a label', () => {
		expect(mount(UiIcon, { props: { name: 'gear' } }).attributes('aria-hidden')).toBe('true')
		const named = mount(UiIcon, { props: { name: 'gear', label: 'Settings' } })
		expect(named.attributes('role')).toBe('img')
		expect(named.attributes('aria-label')).toBe('Settings')
	})

	it('can draw its strokes in, each path measured as length 1', () => {
		const paths = mount(UiIcon, { props: { name: 'check', draw: true } }).findAll('path')
		expect(paths.every((p) => p.attributes('pathLength') === '1')).toBe(true)
		expect(paths.every((p) => p.classes('ui-icon__draw'))).toBe(true)
		const still = mount(UiIcon, { props: { name: 'check' } }).find('path')
		expect(still.attributes('pathLength')).toBeUndefined()
	})

	it('draws every icon of the set on the 24 px grid', () => {
		for (const name of Object.keys(ICONS) as (keyof typeof ICONS)[]) {
			const svg = mount(UiIcon, { props: { name } })
			expect(svg.attributes('viewBox')).toBe('0 0 24 24')
			expect(svg.findAll('path').length).toBe(ICONS[name].paths.length)
		}
	})
})

describe('UiSurface', () => {
	it('maps each material to its class', () => {
		const cls = (material: 'glass' | 'sheet' | 'thin') =>
			mount(UiSurface, { props: { material } }).classes()
		expect(cls('glass')).toContain('ui-glass')
		expect(cls('sheet')).toEqual(expect.arrayContaining(['ui-glass', 'ui-glass--sheet']))
		expect(cls('thin')).toContain('ui-material')
		expect(cls('thin')).not.toContain('ui-glass')
	})
})

describe('UiButton', () => {
	it('is busy, not clickable, and shows a spinner while loading', async () => {
		const button = mount(UiButton, { props: { loading: true }, slots: { default: 'Starting…' } })
		expect(button.attributes('aria-busy')).toBe('true')
		expect(button.attributes('disabled')).toBeDefined()
		expect(button.find('.ui-button__spinner').exists()).toBe(true)
		await button.setProps({ loading: false })
		expect(button.attributes('aria-busy')).toBeUndefined()
		expect(button.find('.ui-button__spinner').exists()).toBe(false)
	})

	it('has a prominent and a neutral variant', () => {
		expect(mount(UiButton, { props: { variant: 'primary' } }).classes()).toContain(
			'ui-button--primary',
		)
		expect(mount(UiButton).classes()).toContain('ui-button--glass')
	})
})

describe('UiSegmentedControl', () => {
	const options = [
		{ value: 'a', label: 'Alpha' },
		{ value: 'b', label: 'Beta' },
		{ value: 'c', label: 'Gamma' },
	]
	// Mounted with a working v-model: each choice is written back into the props
	function control(modelValue: string) {
		const wrapper = mount(UiSegmentedControl, {
			props: {
				options,
				label: 'Letters',
				modelValue,
				'onUpdate:modelValue': (v: string) => wrapper.setProps({ modelValue: v }),
			},
			attachTo: document.body,
		})
		return wrapper
	}

	it('is a radio group with the chosen option checked and focusable', () => {
		const wrapper = control('b')
		expect(wrapper.attributes('role')).toBe('radiogroup')
		const radios = wrapper.findAll('[role=radio]')
		expect(radios.map((r) => r.attributes('aria-checked'))).toEqual(['false', 'true', 'false'])
		expect(radios.map((r) => r.attributes('tabindex'))).toEqual(['-1', '0', '-1'])
		wrapper.unmount()
	})

	it('slides one thumb to the chosen segment', async () => {
		const wrapper = control('b')
		const style = () => wrapper.attributes('style') ?? ''
		expect(wrapper.findAll('.ui-segmented__thumb')).toHaveLength(1)
		expect(style()).toContain('--count: 3')
		expect(style()).toContain('--index: 1')
		await wrapper.findAll('[role=radio]')[2].trigger('click')
		expect(style()).toContain('--index: 2')
		wrapper.unmount()
	})

	it('chooses by click and by arrow keys, wrapping around', async () => {
		const wrapper = control('a')
		await wrapper.findAll('[role=radio]')[2].trigger('click')
		expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['c'])
		await nextTick()
		await wrapper.findAll('[role=radio]')[2].trigger('keydown', { key: 'ArrowRight' })
		expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['a'])
		await nextTick()
		await wrapper.findAll('[role=radio]')[0].trigger('keydown', { key: 'ArrowLeft' })
		expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['c'])
		wrapper.unmount()
	})
})

describe('UiStepper', () => {
	// Mounted with a working v-model: each step is written back into the props
	function stepper(modelValue: number, props = {}) {
		const wrapper = mount(UiStepper, {
			props: {
				label: 'Strings',
				min: 4,
				max: 6,
				decrementLabel: 'Fewer',
				incrementLabel: 'More',
				modelValue,
				'onUpdate:modelValue': (v: number) => wrapper.setProps({ modelValue: v }),
				...props,
			},
			attachTo: document.body,
		})
		return wrapper
	}
	const steps = (wrapper: ReturnType<typeof stepper>) =>
		(wrapper.emitted('update:modelValue') ?? []).map(([v]) => v)

	it('is a spin button named by its label, with its value, its bounds and its text', () => {
		const wrapper = stepper(5, { valueText: '5 strings' })
		const field = wrapper.find('[role=spinbutton]')
		expect(field.attributes()).toMatchObject({
			'aria-label': 'Strings',
			'aria-valuenow': '5',
			'aria-valuemin': '4',
			'aria-valuemax': '6',
			'aria-valuetext': '5 strings',
			tabindex: '0',
		})
		expect(field.text()).toBe('5 strings')
		wrapper.unmount()

		const plain = stepper(5)
		expect(plain.find('[role=spinbutton]').text()).toBe('5')
		plain.unmount()
	})

	it('steps with − and +, and dims each button at its bound', async () => {
		const wrapper = stepper(5)
		const [fewer, more] = wrapper.findAll('button')
		expect([fewer.attributes('aria-label'), more.attributes('aria-label')]).toEqual([
			'Fewer',
			'More',
		])
		await more.trigger('click')
		expect(more.attributes('disabled')).toBeDefined()
		await more.trigger('click') // dimmed: nothing happens
		await fewer.trigger('click')
		await fewer.trigger('click')
		expect(fewer.attributes('disabled')).toBeDefined()
		expect(more.attributes('disabled')).toBeUndefined()
		expect(steps(wrapper)).toEqual([6, 5, 4])
		wrapper.unmount()
	})

	it('keeps its buttons out of the Tab order: a tap hands focus to the value', async () => {
		const wrapper = stepper(5)
		const buttons = wrapper.findAll('button')
		expect(buttons.map((b) => b.attributes('tabindex'))).toEqual(['-1', '-1'])
		await buttons[1].trigger('click')
		expect(document.activeElement).toBe(wrapper.find('[role=spinbutton]').element)
		wrapper.unmount()
	})

	it('steps with the arrow keys, Home and End go to the bounds, and it never leaves them', async () => {
		const wrapper = stepper(5)
		const field = wrapper.find('[role=spinbutton]')
		for (const key of ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowLeft', 'ArrowRight']) {
			await field.trigger('keydown', { key })
		}
		await field.trigger('keydown', { key: 'End' })
		await field.trigger('keydown', { key: 'Home' })
		await field.trigger('keydown', { key: 'Enter' }) // not a step
		expect(steps(wrapper)).toEqual([6, 5, 4, 5, 6, 4])
		wrapper.unmount()
	})
})

describe('UiSearchField', () => {
	it('clears with its button, which only shows when there is text', async () => {
		const field = mount(UiSearchField, {
			props: { label: 'Search', clearLabel: 'Clear', modelValue: '' },
		})
		expect(field.find('button').exists()).toBe(false)
		await field.setProps({ modelValue: 'drop' })
		await field.find('button[aria-label=Clear]').trigger('click')
		expect(field.emitted('update:modelValue')?.at(-1)).toEqual([''])
	})
})

describe('UiListRow', () => {
	it('marks the selected row and keeps its action outside the row button', async () => {
		const row = mount(UiListRow, {
			props: { title: 'Standard', selected: true },
			slots: { default: 'E4 B3', action: '<button class="delete">x</button>' },
		})
		const main = row.find('.ui-list-row__main')
		expect(main.attributes('aria-current')).toBe('true')
		expect(main.find('.ui-list-row__check').exists()).toBe(true)
		expect(main.find('.delete').exists()).toBe(false)
		await main.trigger('click')
		expect(row.emitted('select')).toHaveLength(1)
	})
})

describe('UiStatusPill', () => {
	it('keeps its place but hides from everyone when hidden', () => {
		const pill = mount(UiStatusPill, { props: { hidden: true }, slots: { default: 'Tune up' } })
		expect(pill.classes()).toContain('is-hidden')
		expect(pill.attributes('aria-hidden')).toBe('true')
	})
})

describe('UiSheet', () => {
	const sheet = () =>
		mount(UiSheet, {
			props: { title: 'Tunings', closeLabel: 'Close' },
			slots: { default: '<button class="inside">One</button>' },
			attachTo: document.body,
		})

	it('is a modal dialog named by its title', () => {
		const wrapper = sheet()
		const dialog = wrapper.find('[role=dialog]')
		expect(dialog.attributes('aria-modal')).toBe('true')
		const titleId = dialog.attributes('aria-labelledby')
		expect(wrapper.find(`#${titleId}`).text()).toBe('Tunings')
		wrapper.unmount()
	})

	it('closes with its button, with Escape and with a tap on the scrim, not inside', async () => {
		const wrapper = sheet()
		await wrapper.find('button[aria-label=Close]').trigger('click')
		await wrapper.find('[role=dialog]').trigger('keydown', { key: 'Escape' })
		await wrapper.trigger('click') // the scrim itself
		await wrapper.find('[role=dialog]').trigger('click') // inside: ignored
		expect(wrapper.emitted('close')).toHaveLength(3)
		wrapper.unmount()
	})

	it('keeps Tab inside, wrapping past controls that are out of the Tab order', async () => {
		const wrapper = mount(UiSheet, {
			props: { title: 'Settings', closeLabel: 'Close' },
			slots: { default: '<button class="last">Last</button><button tabindex="-1">Off</button>' },
			attachTo: document.body,
		})
		const close = wrapper.find('button[aria-label=Close]')
		const last = wrapper.find('.last')
		;(last.element as HTMLElement).focus()
		await last.trigger('keydown', { key: 'Tab' })
		expect(document.activeElement).toBe(close.element)
		await close.trigger('keydown', { key: 'Tab', shiftKey: true })
		expect(document.activeElement).toBe(last.element)
		wrapper.unmount()
	})
})
