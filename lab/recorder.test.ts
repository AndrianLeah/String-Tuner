// @vitest-environment happy-dom
/** The recording page as the player uses it: buttons, microphone, what is kept. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import page from './index.html?raw'
import { TAKES } from './takes'

const store = vi.hoisted(() => ({
	saveTake: vi.fn<(take: { id: string }) => Promise<void>>(async () => {}),
	savedIds: vi.fn(async (): Promise<string[]> => []),
	allTakes: vi.fn(async () => []),
	forgetTake: vi.fn<(id: string) => Promise<void>>(async () => {}),
	forgetAll: vi.fn(async () => {}),
}))
vi.mock('./store', () => store)

const RATE = 48000
const button = (id: string) => document.getElementById(id) as HTMLButtonElement
/** Microphones handed out, and those still on */
let asked = 0
let on = 0
let allow: (() => void)[] = []
let heard: ((event: { data: Float32Array }) => void)[] = []
let persist: ReturnType<typeof vi.fn>

/** Let the page do what it has begun */
const settle = async () => {
	for (let i = 0; i < 20; i++) await Promise.resolve()
}

/** `seconds` of sound into every open microphone: a note, or a quiet room */
function play(seconds: number, loud: number) {
	const block = 1024
	for (let n = 0; n < seconds * RATE; n += block) {
		const data = Float32Array.from({ length: block }, (_, i) => {
			const t = (n + i) / RATE
			return loud * Math.sin(2 * Math.PI * 110 * t) * Math.exp(-t) + 1e-4 * Math.sin(i * 7.7)
		})
		for (const listen of heard) listen({ data })
	}
}
const pluck = async () => {
	play(1.5, 0)
	play(5, 0.3)
	await settle()
	await vi.advanceTimersByTimeAsync(50)
}

async function openPage(saved: string[] = []) {
	store.savedIds.mockResolvedValue(saved)
	document.body.innerHTML = /<body>([\s\S]*)<\/body>/
		.exec(page)![1]
		.replace(/<script[\s\S]*<\/script>/, '')
	vi.resetModules()
	await import('./recorder')
	await settle()
}

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
	asked = on = 0
	allow = []
	heard = []
	persist = vi.fn(async () => true)
	vi.stubGlobal(
		'AudioContext',
		class {
			sampleRate = RATE
			audioWorklet = { addModule: async () => {} }
			resume = async () => {}
			close = async () => {}
			createMediaStreamSource = () => ({ connect() {} })
		},
	)
	vi.stubGlobal(
		'AudioWorkletNode',
		class {
			port = {
				set onmessage(listen: (event: { data: Float32Array }) => void) {
					heard.push(listen)
				},
			}
		},
	)
	vi.stubGlobal('navigator', {
		language: 'en',
		storage: { persist },
		mediaDevices: {
			getUserMedia: () => {
				asked++
				return new Promise((resolve) =>
					allow.push(() => {
						on++
						const track = Object.assign(new EventTarget(), { stop: () => on-- })
						resolve({ getTracks: () => [track] })
					}),
				)
			},
		},
	})
})
afterEach(() => {
	vi.useRealTimers()
	vi.unstubAllGlobals()
	vi.clearAllMocks()
})

const allowAll = async () => {
	for (const yes of allow.splice(0)) yes()
	await settle()
}

it('Start tapped twice while the microphone opens: one microphone, one take for each pluck', async () => {
	await openPage()
	button('start').click()
	button('start').click()
	await allowAll()
	expect(asked).toBe(1)
	await pluck()
	expect(store.saveTake.mock.calls.map(([take]) => take.id)).toEqual([TAKES[0].id])
	button('start').click() // Pause
	expect(on).toBe(0)
})

it('Start works again after the microphone was refused', async () => {
	await openPage()
	const refused = vi
		.spyOn(navigator.mediaDevices, 'getUserMedia')
		.mockRejectedValueOnce(new Error())
	button('start').click()
	await settle()
	expect(button('start').disabled).toBe(false)
	refused.mockRestore()
	button('start').click()
	await allowAll()
	expect(on).toBe(1)
})

it('asks the browser not to clean the takes away', async () => {
	await openPage()
	button('start').click()
	await allowAll()
	expect(persist).toHaveBeenCalled()
})

it('the last take can be done again too', async () => {
	const last = TAKES[TAKES.length - 1].id
	await openPage(TAKES.slice(0, -1).map((take) => take.id))
	button('start').click()
	await allowAll()
	await pluck()
	expect(store.saveTake.mock.calls.map(([take]) => take.id)).toEqual([last])
	expect(button('again').hidden).toBe(false)
	button('again').click()
	await settle()
	expect(store.forgetTake).toHaveBeenCalledWith(last)
	expect(button('start').hidden).toBe(false)
	expect(button('start').textContent).toMatch(/\S/)
})

it('a phone locked in the middle of a take: the take starts over', async () => {
	await openPage()
	button('start').click()
	await allowAll()
	play(1.5, 0)
	play(1, 0.3)
	document.dispatchEvent(new Event('visibilitychange'))
	play(3.5, 0)
	await settle()
	expect(store.saveTake).not.toHaveBeenCalled()
})
