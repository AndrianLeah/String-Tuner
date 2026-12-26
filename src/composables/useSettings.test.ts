// @vitest-environment happy-dom
/**
 * The settings saved under 'string-tuner-settings', each checked on its own. The module keeps
 * one copy of the settings, read when it is first imported, so each test imports it afresh after
 * putting what it needs in the storage.
 */
import { describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import type { AppSettings } from './useSettings'

const KEY = 'string-tuner-settings'
/** Where the settings were saved before the key was renamed */
const OLD_KEY = 'accordatore_settings'

/**
 * The settings module as the app starts with `stored` saved under `key` (a raw string is saved as
 * it is)
 */
async function startWith(stored?: unknown, key = KEY) {
	localStorage.clear()
	if (stored !== undefined) {
		localStorage.setItem(key, typeof stored === 'string' ? stored : JSON.stringify(stored))
	}
	vi.resetModules()
	return import('./useSettings')
}

const saved = () => JSON.parse(localStorage.getItem(KEY) ?? 'null')

/** What the version before these settings had saved */
const BEFORE = { theme: 'light', language: 'it', referencePitch: 442 }
const DEFAULTS = {
	referencePitch: 440,
	toleranceCents: 3,
	capo: 0,
	noteNames: 'letters',
	view: 'needle',
	vibrate: true,
}

describe('when the app starts', () => {
	it('with nothing saved, every setting has its default', async () => {
		const { loadSettings, useSettings } = await startWith()
		expect(loadSettings()).toMatchObject(DEFAULTS)
		expect(useSettings().settings.value).toEqual(loadSettings())
	})

	it('settings saved by the version before keep every value, the new ones have their default', async () => {
		const { loadSettings } = await startWith(BEFORE)
		expect(loadSettings()).toEqual({ ...DEFAULTS, ...BEFORE })
	})

	it('Chinese from when there was only one is Simplified Chinese', async () => {
		const { loadSettings } = await startWith({ ...BEFORE, language: 'zh' })
		expect(loadSettings()).toEqual({ ...DEFAULTS, ...BEFORE, language: 'zh-Hans' })
	})

	it('speaks the language of the device, unless another was chosen', async () => {
		const languages = vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['sv', 'de-AT'])
		expect((await startWith()).loadSettings().language).toBe('de')
		expect((await startWith({ language: 'ja' })).loadSettings().language).toBe('ja')
		languages.mockRestore()
	})

	it('settings that cannot be read are the defaults', async () => {
		const { loadSettings } = await startWith('{"theme": "light", "refer')
		expect(loadSettings()).toMatchObject(DEFAULTS)
		expect((await startWith('null')).loadSettings()).toMatchObject(DEFAULTS)
	})

	const GOOD: AppSettings = {
		theme: 'light',
		language: 'it',
		referencePitch: 432,
		toleranceCents: 5,
		capo: 2,
		noteNames: 'solfege',
		view: 'graph',
		vibrate: false,
	}

	it('keeps every good value', async () => {
		expect((await startWith(GOOD)).loadSettings()).toEqual(GOOD)
	})

	it.each([
		['referencePitch', [399, 481, 440.5, '442', null, true]],
		['toleranceCents', [0, 2, 4, '3', null]],
		['capo', [-1, 13, 1.5, '2', null]],
		['noteNames', ['words', 1, null]],
		['view', ['clock', 0, null, 'constructor']],
		['vibrate', ['yes', 1, null]],
	] as const)('one bad value does not cost the others: %s', async (key, values) => {
		for (const value of values) {
			const { loadSettings } = await startWith({ ...GOOD, [key]: value })
			expect(loadSettings(), String(value)).toEqual({ ...GOOD, [key]: DEFAULTS[key] })
		}
	})
})

describe('settings saved under the old key', () => {
	it('move to the new key, every setting kept', async () => {
		const { loadSettings } = await startWith(BEFORE, OLD_KEY)
		expect(loadSettings()).toMatchObject(BEFORE)
		expect(saved()).toEqual(BEFORE)
		expect(localStorage.getItem(OLD_KEY)).toBeNull()
	})

	it('give way to settings already saved under the new key', async () => {
		const newer = { theme: 'dark', language: 'en', referencePitch: 444 }
		localStorage.clear()
		localStorage.setItem(OLD_KEY, JSON.stringify(BEFORE))
		localStorage.setItem(KEY, JSON.stringify(newer))
		vi.resetModules()
		const { loadSettings } = await import('./useSettings')
		expect(loadSettings()).toMatchObject(newer)
		expect(localStorage.getItem(OLD_KEY)).toBeNull()
	})
})

describe('changing a setting', () => {
	it('saves it with the others, and the next start has it', async () => {
		const { useSettings } = await startWith(BEFORE)
		const { settings, setSetting } = useSettings()
		setSetting('view', 'strobe')
		setSetting('capo', 3)
		expect(settings.value).toMatchObject({ ...BEFORE, view: 'strobe', capo: 3 })
		await nextTick()
		expect(saved()).toEqual({ ...DEFAULTS, ...BEFORE, view: 'strobe', capo: 3 })

		vi.resetModules()
		const restarted = await import('./useSettings')
		expect(restarted.useSettings().settings.value).toMatchObject({ view: 'strobe', capo: 3 })
	})

	it('numbers are whole and stop at their limits: A4 from 400 to 480 Hz, the capo from 0 to 12', async () => {
		const { useSettings } = await startWith()
		const { settings, setSetting } = useSettings()
		const after = (key: 'referencePitch' | 'capo', value: number) => {
			setSetting(key, value)
			return settings.value[key]
		}
		expect(after('referencePitch', 441.4)).toBe(441)
		expect(after('referencePitch', 480)).toBe(480)
		expect(after('referencePitch', 481)).toBe(480)
		expect(after('referencePitch', 390)).toBe(400)
		expect(after('referencePitch', Number.NaN)).toBe(400)
		expect(after('capo', 13)).toBe(12)
		expect(after('capo', -1)).toBe(0)
	})

	it('the same value again changes nothing', async () => {
		const { useSettings } = await startWith()
		const { settings, setSetting } = useSettings()
		const before = settings.value
		setSetting('capo', 0)
		expect(settings.value).toBe(before)
	})
})
