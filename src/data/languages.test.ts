import { expect, it } from 'vitest'
import { deviceLanguage } from './languages'

it.each([
	[['it-IT', 'en'], 'it'],
	[['en-GB'], 'en'],
	[['pt-PT'], 'pt-BR'],
	[['pt'], 'pt-BR'],
	[['zh-TW'], 'zh-Hant'],
	[['zh-HK'], 'zh-Hant'],
	[['zh-Hant-MO'], 'zh-Hant'],
	[['zh'], 'zh-Hans'],
	[['zh-CN'], 'zh-Hans'],
	[['zh-SG'], 'zh-Hans'],
	[['sv', 'de-AT', 'fr'], 'de'],
	[['sv'], 'en'],
	[[], 'en'],
	[['not a language', 'ja-JP'], 'ja'],
])('a device in %j gets %s', (preferred, language) => {
	expect(deviceLanguage(preferred)).toBe(language)
})
