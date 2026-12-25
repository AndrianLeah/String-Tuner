// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { hertz } from './components/reading'
import { i18n, showLanguage } from './i18n'

const { t } = i18n.global

beforeEach(() => showLanguage('en'))

it('English is there from the start', () => {
	expect(t('tuner.start')).toBe('Start')
})

it('another language is loaded when it is asked for', async () => {
	await showLanguage('de')
	expect(t('tuner.start')).toBe('Start')
	expect(t('settings.title')).toBe('Einstellungen')
	await showLanguage('zh-Hant')
	expect(t('settings.title')).toBe('設定')
})

it('the page says which language it is in', async () => {
	await showLanguage('zh-Hans')
	await nextTick()
	expect(document.documentElement.lang).toBe('zh-Hans')
	await showLanguage('it')
	await nextTick()
	expect(document.documentElement.lang).toBe('it')
})

it('two choices in a row: the last one stays', async () => {
	const first = showLanguage('ru')
	const second = showLanguage('en')
	await Promise.all([first, second])
	expect(i18n.global.locale.value).toBe('en')
})

it.each([
	['en', ['1 string', '2 strings', '6 strings']],
	['it', ['1 corda', '2 corde', '6 corde']],
	['ru', ['1 струна', '2 струны', '6 струн']],
	['uk', ['1 струна', '4 струни', '5 струн']],
	['pl', ['1 struna', '3 struny', '8 strun']],
	['tr', ['1 tel', '2 tel', '6 tel']],
	['ja', ['1弦', '2弦', '6弦']],
] as const)('counts in %s', async (language, counted) => {
	await showLanguage(language)
	const { value: locale } = i18n.global.locale
	expect(locale).toBe(language)
	const shown = counted.map((text) => t('tuning.strings', parseInt(text)))
	expect(shown).toEqual(counted)
})

it('numbers are written as in the language', async () => {
	expect(hertz(82.407, t, 'de')).toBe('82,4 Hz')
	expect(hertz(82.407, t, 'en')).toBe('82.4 Hz')
	await showLanguage('ru')
	expect(hertz(82.407, t, 'ru')).toBe('82,4 Гц')
})

it('without its file the app stays in the language it is in', async () => {
	vi.resetModules()
	vi.doMock('./locales/fr.json', () => {
		throw new Error('offline')
	})
	const { i18n: other, showLanguage: show } = await import('./i18n')
	await show('fr')
	expect(other.global.locale.value).toBe('en')
	vi.doUnmock('./locales/fr.json')
})
