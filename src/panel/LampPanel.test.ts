// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { useSettings } from '../composables/useSettings'
import { fakeCanvas } from '../test/canvas'
import UiSheet from '../ui/UiSheet.vue'
import LampPanel from './LampPanel.vue'
import MiniPanel from './MiniPanel.vue'
import { INITIAL_STATE, type PanelState } from './scenes'

let canvas: ReturnType<typeof fakeCanvas>
const draw = (count: number) => canvas.draw(count)

function show(state: Partial<PanelState>) {
	return mount(LampPanel, {
		props: { state: { ...INITIAL_STATE, ...state } },
		attachTo: document.body,
	})
}

beforeEach(() => {
	canvas = fakeCanvas()
})
afterEach(() => {
	document.body.innerHTML = ''
	vi.restoreAllMocks()
	vi.unstubAllGlobals()
})

it('is a picture for the eyes only: words say the same next to it', () => {
	const wrapper = show({})
	expect(wrapper.find('canvas').attributes('aria-hidden')).toBe('true')
	wrapper.unmount()
})

it('mounts where nothing can be drawn', () => {
	vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(null)
	const wrapper = show({})
	expect(canvas.frames.size).toBe(0)
	wrapper.unmount()
})

describe('frames', () => {
	it('stop when nothing moves, and start again when the state changes', async () => {
		const wrapper = show({ scene: 'done' })
		expect(draw(500)).toBeLessThan(200)
		expect(canvas.frames.size).toBe(0)
		await wrapper.setProps({ state: { ...INITIAL_STATE, scene: 'blocked' } })
		expect(canvas.frames.size).toBe(1)
		wrapper.unmount()
	})

	it('stop while the page is hidden', async () => {
		const wrapper = show({})
		draw(10)
		expect(canvas.frames.size).toBe(1)
		const visible = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
		document.dispatchEvent(new Event('visibilitychange'))
		expect(draw(10)).toBe(0)
		visible.mockReturnValue('visible')
		document.dispatchEvent(new Event('visibilitychange'))
		await nextTick()
		expect(canvas.frames.size).toBe(1)
		wrapper.unmount()
	})

	it('stop when the panel goes', () => {
		const wrapper = show({})
		draw(3)
		wrapper.unmount()
		expect(draw(10)).toBe(0)
		document.dispatchEvent(new Event('visibilitychange'))
		expect(canvas.frames.size).toBe(0)
	})
})

describe('how many pictures a second', () => {
	/** The screen shows this many; a phone's as well */
	const ALL = 60
	const tuning = { scene: 'tune', note: 'A', octave: 2, cents: -20 } as const

	beforeEach(() => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
	})
	afterEach(() => {
		vi.useRealTimers()
	})

	it('at rest, few: the sound round the fork swells slowly, and is still in between', () => {
		const wrapper = show({})
		canvas.pass(1000)
		const drawn = canvas.pass(10_000) / 10
		expect(drawn).toBeGreaterThan(5)
		expect(drawn).toBeLessThan(15)
		wrapper.unmount()
	})

	it.each([
		['the needle', tuning],
		['the strobe', { ...tuning, view: 'strobe' }],
		['the microphone', { scene: 'level', level: 0.4 }],
	] as const)('%s: all of them', (_name, state) => {
		const wrapper = show(state)
		expect(canvas.pass(2000) / 2).toBeGreaterThan(ALL)
		wrapper.unmount()
	})

	it('Start and a tap are answered by the very next one, wherever the swell is', async () => {
		for (const wait of [2000, 2040, 2400, 2900]) {
			const wrapper = show({})
			canvas.pass(wait)
			await wrapper.setProps({ state: { ...INITIAL_STATE, scene: 'asking' } })
			expect(canvas.pass(320)).toBe(20)
			wrapper.unmount()
			const other = show({})
			canvas.pass(wait)
			await other.find('canvas').trigger('pointerdown', { clientX: 10, clientY: 10 })
			expect(canvas.pass(640)).toBe(40)
			other.unmount()
		}
	})

	it('Stop is as smooth as before, until the fork is there', async () => {
		const wrapper = show({ scene: 'level', level: 0.4 })
		canvas.pass(1000)
		await wrapper.setProps({ state: INITIAL_STATE })
		expect(canvas.pass(960)).toBe(60)
		wrapper.unmount()
	})

	describe('under a sheet', () => {
		/** The panel, and up to two sheets over it: in the first the three small pictures */
		function page(state: Partial<PanelState> = {}) {
			const shown = ref<PanelState>({ ...INITIAL_STATE, ...state })
			const settings = ref(false)
			const languages = ref(false)
			const sheet = (title: string, inside: () => unknown) =>
				h(UiSheet, { title, closeLabel: 'Close' }, { default: inside })
			const App = defineComponent(() => () => [
				h(LampPanel, { state: shown.value }),
				settings.value ? sheet('Settings', () => h(MiniPanel, { view: 'needle' })) : null,
				languages.value ? sheet('Language', () => 'English') : null,
			])
			const wrapper = mount(App, { attachTo: document.body })
			return { wrapper, shown, settings, languages }
		}

		it('the panel draws none, not even while tuning, and goes on when the sheet closes', async () => {
			for (const state of [{}, tuning]) {
				const { wrapper, languages } = page(state)
				canvas.pass(500)
				languages.value = true
				await nextTick()
				canvas.pass(500)
				expect(canvas.pass(5000)).toBe(0)
				languages.value = false
				await nextTick()
				expect(canvas.pass(16)).toBe(1)
				expect(canvas.pass(3000)).toBeGreaterThan(20)
				wrapper.unmount()
			}
		})

		it('what changed meanwhile is there in the first picture', async () => {
			const { wrapper, shown, languages } = page()
			canvas.pass(500)
			languages.value = true
			await nextTick()
			canvas.pass(500)
			shown.value = { ...INITIAL_STATE, scene: 'done' }
			await nextTick()
			expect(canvas.pass(3000)).toBe(0)
			languages.value = false
			await nextTick()
			// The check is drawn already: only the lamps' own inertia is left
			expect(canvas.pass(3000)).toBeLessThan(30)
			wrapper.unmount()
		})

		it('the small pictures of the views: few, and none under another sheet', async () => {
			const { wrapper, settings, languages } = page()
			settings.value = true
			await nextTick()
			canvas.pass(500)
			const drawn = canvas.pass(5000) / 5
			expect(drawn).toBeGreaterThan(5)
			expect(drawn).toBeLessThan(ALL / 2)
			languages.value = true
			await nextTick()
			canvas.pass(500)
			expect(canvas.pass(5000)).toBe(0)
			languages.value = false
			await nextTick()
			expect(canvas.pass(1000)).toBeGreaterThan(5)
			wrapper.unmount()
		})

		it('it takes the colours of a new theme, once', async () => {
			const { wrapper, languages } = page()
			canvas.pass(500)
			languages.value = true
			await nextTick()
			canvas.pass(500)
			const { settings, setSetting } = useSettings()
			const before = settings.value.theme
			setSetting('theme', before === 'dark' ? 'light' : 'dark')
			await nextTick()
			expect(canvas.pass(2000)).toBe(1)
			setSetting('theme', before)
			wrapper.unmount()
		})
	})

	it('off the screen, none; back on it, at once', () => {
		let tell: (visible: boolean) => void = () => {}
		vi.stubGlobal(
			'IntersectionObserver',
			class {
				constructor(heard: (entries: { isIntersecting: boolean }[]) => void) {
					tell = (isIntersecting) => heard([{ isIntersecting }])
				}
				observe() {}
				disconnect() {}
			},
		)
		const wrapper = show(tuning)
		canvas.pass(500)
		tell(false)
		expect(canvas.pass(3000)).toBe(0)
		tell(true)
		expect(canvas.pass(160)).toBe(10)
		wrapper.unmount()
	})
})

it('tells which lamp was tapped', async () => {
	const wrapper = show({})
	const canvas = wrapper.find('canvas')
	vi.spyOn(canvas.element, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 20, 187, 250))
	// Half size: lamp 18 is 18 × 4.8 + 7.1 px from the left, lamp 30 is 30 × 4.8 + 7.4 from the top
	await canvas.trigger('pointerdown', { clientX: 10 + 93.5, clientY: 20 + 151.4 })
	expect(wrapper.emitted('tap')).toEqual([[{ col: 18, row: 30 }]])
	wrapper.unmount()
})
