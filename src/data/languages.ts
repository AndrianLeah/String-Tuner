/** The languages the app speaks, each called as it calls itself; English is the base */
export const LANGUAGES = [
	{ code: 'en', name: 'English' },
	{ code: 'it', name: 'Italiano' },
	{ code: 'zh', name: '中文' },
] as const

export type AppLanguage = (typeof LANGUAGES)[number]['code']
