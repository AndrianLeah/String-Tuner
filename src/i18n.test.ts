// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { i18n } from './i18n'

describe('language of the page', () => {
	it('follows the language chosen in the settings', async () => {
		i18n.global.locale.value = 'zh'
		await nextTick()
		expect(document.documentElement.lang).toBe('zh')
		i18n.global.locale.value = 'it'
		await nextTick()
		expect(document.documentElement.lang).toBe('it')
	})
})
