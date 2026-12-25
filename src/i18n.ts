import { watch } from 'vue'
import { createI18n } from 'vue-i18n'
import type { AppLanguage } from './data/languages'
import en from './locales/en.json'

/** English comes with the app; every other language is a file of its own, loaded when it is used */
const files = import.meta.glob<typeof en>(['./locales/*.json', '!./locales/en.json'], {
	import: 'default',
})

/** One, a few, many: as Russian, Ukrainian and Polish count */
const slavic = (language: string) => {
	const rules = new Intl.PluralRules(language)
	const form: Partial<Record<Intl.LDMLPluralRule, number>> = { one: 0, few: 1 }
	return (count: number) => form[rules.select(count)] ?? 2
}

export const i18n = createI18n({
	legacy: false,
	locale: 'en' as string,
	fallbackLocale: 'en',
	messages: { en } as Record<string, typeof en>,
	pluralRules: { ru: slavic('ru'), uk: slavic('uk'), pl: slavic('pl') },
})

let wanted: AppLanguage = 'en'

/** Speak another language, once its texts are here; without them the app stays as it is */
export async function showLanguage(language: AppLanguage): Promise<void> {
	wanted = language
	const { availableLocales, setLocaleMessage, locale } = i18n.global
	if (!availableLocales.includes(language)) {
		try {
			setLocaleMessage(language, await files[`./locales/${language}.json`]())
		} catch {
			return
		}
	}
	if (wanted === language) locale.value = language
}

// Keep <html lang> on the language shown, for screen readers, hyphenation and translators
watch(i18n.global.locale, (locale) => (document.documentElement.lang = locale), {
	immediate: true,
})
