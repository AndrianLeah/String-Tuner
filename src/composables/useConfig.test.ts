// @vitest-environment happy-dom
/**
 * The active tuning follows the reference pitch (A4) of the settings. useTuner starts again from
 * the first string of a new tuning object, aimed at its frequencies (see useTuner.test.ts,
 * "changing tuning › to another reference pitch"), so a new object here re-aims a running tuner.
 */
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { nextTick, watch } from 'vue'
import { noteToFrequency, PRESET_TUNINGS, type TuningPreset } from '../data/tunings'
import { stringAt } from '../data/ownTuning'
import { useConfig } from './useConfig'
import { useSettings } from './useSettings'

const { settings, setSetting } = useSettings()
const setReferencePitch = (hz: number) => setSetting('referencePitch', hz)
const preset = (id: string) => PRESET_TUNINGS.find((t) => t.id === id) as TuningPreset

/** Every new tuning object `activeTuning` gives from now on */
function watchTunings() {
	const { activeTuning } = useConfig()
	const tunings = vi.fn<(tuning: TuningPreset) => void>()
	onTestFinished(watch(activeTuning, tunings))
	return tunings
}

afterEach(() => {
	setReferencePitch(440)
	setSetting('capo', 0)
	useConfig().selectTuning('std6')
})

describe('activeTuning', () => {
	it('is the chosen preset itself at A4 = 440 Hz', () => {
		expect(useConfig().activeTuning.value).toBe(preset('std6'))
	})

	it('has every string tuned to the reference pitch: A2 = 109.75 Hz at A4 = 439 Hz', () => {
		const { activeTuning } = useConfig()
		setReferencePitch(439)
		const strings = activeTuning.value.tuning
		expect(strings.map((s) => s.note + s.octave)).toEqual(['E2', 'A2', 'D3', 'G3', 'B3', 'E4'])
		expect(strings[1].frequency).toBeCloseTo(109.75, 10)
		expect(strings[0].frequency).toBeCloseTo((noteToFrequency('E', 2) * 439) / 440, 10)
		expect(strings[5].frequency).toBeCloseTo((noteToFrequency('E', 4) * 439) / 440, 10)
	})

	it('calibrates a newly chosen tuning too', () => {
		const { activeTuning, selectTuning } = useConfig()
		setReferencePitch(442)
		selectTuning('dropd')
		expect(activeTuning.value.id).toBe('dropd')
		expect(activeTuning.value.tuning[0].frequency).toBeCloseTo(
			(noteToFrequency('D', 2) * 442) / 440,
			10,
		)
	})

	it('is a new tuning each time the reference pitch changes, back to 440 Hz included', async () => {
		const tunings = watchTunings()
		setReferencePitch(441)
		await nextTick()
		expect(tunings).toHaveBeenCalledTimes(1)
		expect(tunings.mock.calls[0][0].tuning[1].frequency).toBeCloseTo(110.25, 10)

		setReferencePitch(440)
		await nextTick()
		expect(tunings).toHaveBeenCalledTimes(2)
		expect(tunings.mock.calls[1][0]).toBe(preset('std6'))
	})

	it('goes up with the capo, before the reference pitch', async () => {
		const tunings = watchTunings()
		setSetting('capo', 2)
		await nextTick()
		expect(tunings).toHaveBeenCalledTimes(1)
		setReferencePitch(432)
		const { activeTuning } = useConfig()
		expect(activeTuning.value.id).toBe('std6')
		expect(activeTuning.value.tuning[1]).toMatchObject({ note: 'B', octave: 2 })
		expect(activeTuning.value.tuning[1].frequency).toBeCloseTo((123.4708 * 432) / 440, 3)
	})

	it('stays the same tuning when the theme or the language changes', async () => {
		setReferencePitch(443)
		const tunings = watchTunings()
		setSetting('theme', settings.value.theme === 'dark' ? 'light' : 'dark')
		setSetting('language', settings.value.language === 'it' ? 'en' : 'it')
		await nextTick()
		expect(tunings).not.toHaveBeenCalled()
	})
})

describe('a config saved under the old key', () => {
	it('moves to the new key, custom tunings included', async () => {
		const mine = { ...preset('std6'), id: 'custom-mine', name: 'Mine' }
		const old = { selectedTuningId: 'custom-mine', customTunings: [mine] }
		localStorage.clear()
		localStorage.setItem('accordatore_config', JSON.stringify(old))
		vi.resetModules()
		const { useConfig: startedConfig } = await import('./useConfig')

		const { config, activeTuning } = startedConfig()
		expect(config.value).toEqual(old)
		expect(activeTuning.value.name).toBe('Mine')
		expect(localStorage.getItem('accordatore_config')).toBeNull()
		expect(JSON.parse(localStorage.getItem('string-tuner-config') ?? 'null')).toEqual(old)
	})
})

describe('the app open twice', () => {
	const other = { ...preset('std6'), id: 'own-other', name: 'From a friend' }
	const KEY = 'string-tuner-config'
	const stored = () => JSON.parse(localStorage.getItem(KEY) ?? '{}')
	/** The other copy saves a tuning */
	const saveInTheOther = () =>
		localStorage.setItem(
			KEY,
			JSON.stringify({ selectedTuningId: 'own-other', customTunings: [other] }),
		)

	it('a tuning saved in the other is not erased by a change here', async () => {
		const { selectTuning, ownTunings } = useConfig()
		selectTuning('std6')
		await nextTick()
		saveInTheOther()
		selectTuning('dropd')
		await nextTick()
		expect(stored().customTunings).toMatchObject([{ name: 'From a friend' }])
		expect(stored().selectedTuningId).toBe('dropd')
		expect(ownTunings.value).toHaveLength(1)
	})

	it('it is in the list here at once, and what is being tuned here stays', async () => {
		const { selectTuning, ownTunings, activeTuning, deleteCustomTuning } = useConfig()
		for (const { id } of ownTunings.value) deleteCustomTuning(id)
		selectTuning('dropd')
		await nextTick()
		const tunings = watchTunings()
		saveInTheOther()
		window.dispatchEvent(new StorageEvent('storage', { key: KEY }))
		await nextTick()
		expect(ownTunings.value.map((t) => t.name)).toEqual(['From a friend'])
		expect(activeTuning.value.id).toBe('dropd')
		expect(tunings).not.toHaveBeenCalled()
		deleteCustomTuning('own-other')
	})
})

describe('own tunings', () => {
	const mine = { name: 'Mine', category: 'bass' as const, tuning: [stringAt(28, 4), stringAt(33)] }
	/** The app as it starts with this in the storage */
	async function startWith(config: unknown) {
		localStorage.clear()
		localStorage.setItem('string-tuner-config', JSON.stringify(config))
		vi.resetModules()
		return (await import('./useConfig')).useConfig()
	}
	const saved = () => JSON.parse(localStorage.getItem('string-tuner-config') ?? 'null')

	it('a new one is kept with an id of its own, and can be chosen', async () => {
		const app = await startWith({})
		const id = app.saveTuning(mine)
		const other = app.saveTuning(mine)
		expect(other).not.toBe(id)
		app.selectTuning(id)
		expect(app.activeTuning.value).toEqual({ ...mine, id, strings: 2 })
		await nextTick()
		expect(saved().customTunings.map((t: TuningPreset) => t.id)).toEqual([id, other])
	})

	it('one saved again keeps its id and its place; a running tuner sees it at once', async () => {
		const app = await startWith({})
		const id = app.saveTuning(mine)
		app.saveTuning({ ...mine, name: 'Second' })
		app.selectTuning(id)
		expect(app.saveTuning({ ...mine, name: 'First', tuning: [stringAt(30)] }, id)).toBe(id)
		expect(app.config.value.customTunings.map((t) => t.name)).toEqual(['First', 'Second'])
		expect(app.activeTuning.value.tuning[0].note).toBe('F#')
	})

	it('without a name it is "My tuning", in the language of the app', async () => {
		const app = await startWith({})
		const { i18n, showLanguage } = await import('../i18n')
		const nameOf = (id: string) => app.config.value.customTunings.find((t) => t.id === id)?.name
		i18n.global.locale.value = 'en'
		expect(nameOf(app.saveTuning({ ...mine, name: '   ' }))).toBe('My tuning')
		await showLanguage('it')
		expect(nameOf(app.saveTuning({ ...mine, name: '' }))).toBe('La mia accordatura')
	})

	it('a broken one in the storage is left out, the others are kept', async () => {
		const good = { ...mine, id: 'own-1', strings: 2 }
		const broken = { ...good, id: 'own-2', tuning: [{ note: 'E', octave: 1 }] }
		const app = await startWith({ selectedTuningId: 'own-2', customTunings: [broken, good, null] })
		expect(app.config.value.customTunings).toEqual([good])
		expect(app.activeTuning.value.id).toBe('std6')
	})

	it('deleting the one in use goes back to Standard', async () => {
		const app = await startWith({})
		const id = app.saveTuning(mine)
		app.selectTuning(id)
		app.deleteCustomTuning(id)
		expect(app.activeTuning.value.id).toBe('std6')
		expect(app.config.value.customTunings).toEqual([])
	})

	it('where nothing can be stored the app still opens, and a change lasts until it is closed', async () => {
		const no = () => {
			throw new DOMException('', 'SecurityError')
		}
		vi.stubGlobal('localStorage', { getItem: no, setItem: no, removeItem: no })
		onTestFinished(() => void vi.unstubAllGlobals())
		vi.resetModules()
		const app = (await import('./useConfig')).useConfig()
		const { useSettings: freshSettings } = await import('./useSettings')
		app.selectTuning(app.saveTuning(mine))
		freshSettings().setSetting('capo', 1)
		await nextTick()
		expect(app.activeTuning.value.name).toBe('Mine')
		expect(app.activeTuning.value.tuning[0].note).toBe('F')
	})
})
