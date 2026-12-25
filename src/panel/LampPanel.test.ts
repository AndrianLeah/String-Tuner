// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import LampPanel from './LampPanel.vue'
import { INITIAL_STATE, type PanelState } from './scenes'

/** A canvas that swallows whatever is drawn on it */
const pen = () =>
	new Proxy(
		{ createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) },
		{
			get: (target, key) => (key in target ? target[key as 'createImageData'] : () => {}),
			set: () => true,
		},
	) as unknown as CanvasRenderingContext2D

let frames: FrameRequestCallback[] = []
let now = 0
/** Draw `count` frames, 16 ms apart, as long as the panel asks for them; how many it asked for */
function draw(count: number) {
	let drawn = 0
	for (; drawn < count && frames.length > 0; drawn++) {
		const [frame] = frames.splice(0, 1)
		frame((now += 16))
	}
	return drawn
}

function show(state: Partial<PanelState>) {
	return mount(LampPanel, {
		props: { state: { ...INITIAL_STATE, ...state } },
		attachTo: document.body,
	})
}

beforeEach(() => {
	frames = []
	// The panel's clock and the frames' are one
	now = 0
	vi.spyOn(performance, 'now').mockImplementation(() => now)
	vi.stubGlobal('requestAnimationFrame', (frame: FrameRequestCallback) => frames.push(frame))
	vi.stubGlobal('cancelAnimationFrame', () => (frames = []))
	vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(pen as never)
	vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(374)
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
	expect(frames).toHaveLength(0)
	wrapper.unmount()
})

describe('frames', () => {
	it('stop when nothing moves, and start again when the state changes', async () => {
		const wrapper = show({ scene: 'done' })
		expect(draw(500)).toBeLessThan(200)
		expect(frames).toHaveLength(0)
		await wrapper.setProps({ state: { ...INITIAL_STATE, scene: 'blocked' } })
		expect(frames).toHaveLength(1)
		wrapper.unmount()
	})

	it('stop while the page is hidden', async () => {
		const wrapper = show({})
		draw(10)
		expect(frames).toHaveLength(1)
		const visible = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
		document.dispatchEvent(new Event('visibilitychange'))
		expect(draw(10)).toBe(0)
		visible.mockReturnValue('visible')
		document.dispatchEvent(new Event('visibilitychange'))
		await nextTick()
		expect(frames).toHaveLength(1)
		wrapper.unmount()
	})

	it('stop when the panel goes', () => {
		const wrapper = show({})
		draw(3)
		wrapper.unmount()
		expect(draw(10)).toBe(0)
		document.dispatchEvent(new Event('visibilitychange'))
		expect(frames).toHaveLength(0)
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
