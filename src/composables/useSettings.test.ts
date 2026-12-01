// @vitest-environment happy-dom
/**
 * The settings saved under 'accordatore_settings', here the reference pitch (A4). The module keeps
 * one copy of the settings, read when it is first imported, so each test imports it afresh after
 * putting what it needs in the storage.
 */
import { describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'

const KEY = 'accordatore_settings'

/** The settings module as the app starts with `stored` saved (a raw string is saved as it is) */
async function startWith(stored?: unknown) {
	localStorage.clear()
	if (stored !== undefined) {
		localStorage.setItem(KEY, typeof stored === 'string' ? stored : JSON.stringify(stored))
	}
	vi.resetModules()
	return import('./useSettings')
}

const saved = () => JSON.parse(localStorage.getItem(KEY) ?? 'null')

describe('reference pitch when the app starts', () => {
	it('is A4 = 440 Hz when nothing is saved', async () => {
		const { loadSettings, useSettings } = await startWith()
		expect(loadSettings().referencePitch).toBe(440)
		expect(useSettings().settings.value.referencePitch).toBe(440)
	})

	it.each([436, 441, 445])('keeps a saved A4 = %i Hz', async (referencePitch) => {
		const { loadSettings } = await startWith({ theme: 'light', language: 'it', referencePitch })
		expect(loadSettings()).toEqual({ theme: 'light', language: 'it', referencePitch })
	})

	it.each([
		['below the range', 435],
		['above the range', 446],
		['not a whole hertz', 440.5],
		['text', '442'],
		['null', null],
		['a boolean', true],
	])('is 440 Hz instead of a saved value %s, the other settings kept', async (_, value) => {
		const { loadSettings } = await startWith({
			theme: 'light',
			language: 'zh',
			referencePitch: value,
		})
		expect(loadSettings()).toEqual({ theme: 'light', language: 'zh', referencePitch: 440 })
	})

	it('is 440 Hz in settings saved before it existed, the other settings kept', async () => {
		const { loadSettings } = await startWith({ theme: 'dark', language: 'it' })
		expect(loadSettings()).toEqual({ theme: 'dark', language: 'it', referencePitch: 440 })
	})

	it('is 440 Hz when the saved settings are corrupt', async () => {
		const { loadSettings } = await startWith('{"theme": "light", "refer')
		expect(loadSettings().referencePitch).toBe(440)
	})
})

describe('setReferencePitch', () => {
	it('saves it with the other settings, and the next start has it', async () => {
		const { useSettings } = await startWith({ theme: 'light', language: 'it' })
		const { settings, setReferencePitch } = useSettings()
		setReferencePitch(442)
		expect(settings.value.referencePitch).toBe(442)
		await nextTick()
		expect(saved()).toEqual({ theme: 'light', language: 'it', referencePitch: 442 })

		vi.resetModules()
		const restarted = await import('./useSettings')
		expect(restarted.useSettings().settings.value.referencePitch).toBe(442)
	})

	it('rounds to a whole hertz and stays within 436–445 Hz', async () => {
		const { useSettings } = await startWith()
		const { settings, setReferencePitch } = useSettings()
		setReferencePitch(441.4)
		expect(settings.value.referencePitch).toBe(441)
		setReferencePitch(430)
		expect(settings.value.referencePitch).toBe(436)
		setReferencePitch(450)
		expect(settings.value.referencePitch).toBe(445)
		setReferencePitch(Number.NaN)
		expect(settings.value.referencePitch).toBe(445)
	})
})
