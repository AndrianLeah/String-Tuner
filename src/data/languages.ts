/** The languages the app speaks, each called as it calls itself; English is the base */
export const LANGUAGES = [
	{ code: 'en', name: 'English' },
	{ code: 'it', name: 'Italiano' },
	{ code: 'es', name: 'Español' },
	{ code: 'pt-BR', name: 'Português (Brasil)' },
	{ code: 'fr', name: 'Français' },
	{ code: 'de', name: 'Deutsch' },
	{ code: 'nl', name: 'Nederlands' },
	{ code: 'pl', name: 'Polski' },
	{ code: 'tr', name: 'Türkçe' },
	{ code: 'ru', name: 'Русский' },
	{ code: 'uk', name: 'Українська' },
	{ code: 'ja', name: '日本語' },
	{ code: 'ko', name: '한국어' },
	{ code: 'zh-Hans', name: '简体中文' },
	{ code: 'zh-Hant', name: '繁體中文' },
] as const

export type AppLanguage = (typeof LANGUAGES)[number]['code']

/** The language we speak for a tag such as "de-AT" or "zh-HK", if there is one */
function closest(tag: string): AppLanguage | undefined {
	try {
		// "zh-HK" says where, the script says how it is written there: Hant
		const { language, script } = new Intl.Locale(tag).maximize()
		const isSpoken = ({ code }: { code: AppLanguage }) =>
			code === `${language}-${script}` || code.split('-')[0] === language
		const spoken = LANGUAGES.filter(isSpoken)
		return (spoken.find(({ code }) => code === `${language}-${script}`) ?? spoken[0])?.code
	} catch {
		return undefined // Not a language tag
	}
}

/** The first of the device's languages that the app speaks, or English */
export function deviceLanguage(preferred: readonly string[]): AppLanguage {
	for (const tag of preferred) {
		const spoken = closest(tag)
		if (spoken) return spoken
	}
	return 'en'
}
