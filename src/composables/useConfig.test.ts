// @vitest-environment happy-dom
/**
 * The active tuning follows the reference pitch (A4) of the settings. useTuner starts again from
 * the first string of a new tuning object, aimed at its frequencies (see useTuner.test.ts,
 * "changing tuning › to another reference pitch"), so a new object here re-aims a running tuner.
 */
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { nextTick, watch } from 'vue'
import { noteToFrequency, PRESET_TUNINGS, type TuningPreset } from '../data/tunings'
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
