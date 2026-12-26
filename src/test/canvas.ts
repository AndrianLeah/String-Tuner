/** Canvases in the tests: happy-dom has none, so what is drawn goes nowhere, one frame at a time. */
import { vi } from 'vitest'

/** A pen that swallows whatever is drawn with it */
const pen = () =>
	new Proxy(
		{ createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) },
		{
			get: (target, key) => (key in target ? target[key as 'createImageData'] : () => {}),
			set: () => true,
		},
	) as unknown as CanvasRenderingContext2D

/**
 * Canvases `width` px wide whose frames wait for `draw`, or for `pass` where there are timers too
 * (vi.useFakeTimers); undo it with vi's restore and unstub
 */
export function fakeCanvas(width = 374) {
	const frames = new Map<number, FrameRequestCallback>()
	let now = 0
	let last = 0
	// The page's clock and the frames' are one
	vi.spyOn(performance, 'now').mockImplementation(() => now)
	vi.stubGlobal('requestAnimationFrame', (frame: FrameRequestCallback) => {
		frames.set(++last, frame)
		return last
	})
	vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id))
	vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(pen as never)
	vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(width)
	return {
		frames,
		/** Draw up to `count` frames, 16 ms apart, while any is asked for; how many were */
		draw(count: number) {
			let drawn = 0
			for (; drawn < count && frames.size > 0; drawn++) {
				const asked = [...frames.values()]
				frames.clear()
				now += 16
				for (const frame of asked) frame(now)
			}
			return drawn
		},
		/** Let `ms` pass on a screen that shows a picture every 16 ms, timers too; how many were drawn */
		pass(ms: number) {
			let drawn = 0
			for (const end = now + ms; now < end; ) {
				vi.advanceTimersByTime(16)
				now += 16
				const asked = [...frames.values()]
				frames.clear()
				for (const frame of asked) frame(now)
				if (asked.length > 0) drawn++
			}
			return drawn
		},
	}
}
