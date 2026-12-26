import { describe, expect, it } from 'vitest'
import { LANGUAGES } from '../data/languages'

type Messages = { [key: string]: string | Messages }

const files = import.meta.glob<Messages>('./*.json', { import: 'default', eager: true })

function flatten(messages: Messages, prefix = ''): Record<string, string> {
	const out: Record<string, string> = {}
	for (const [key, value] of Object.entries(messages)) {
		const path = prefix ? `${prefix}.${key}` : key
		if (typeof value === 'string') out[path] = value
		else Object.assign(out, flatten(value, path))
	}
	return out
}

const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort()
/** A text that depends on a number has a form for each way of counting, "|" between them */
const forms = (text: string) => text.split(' | ')

const english = flatten(files['./en.json'])
const FORMS: Record<string, number> = { pl: 3, ru: 3, uk: 3, tr: 1, ja: 1, ko: 1 }
const formsIn = (code: string) => (code.startsWith('zh') ? 1 : (FORMS[code] ?? 2))

it('every language has its file, and every file its language', () => {
	const codes = LANGUAGES.map(({ code }) => `./${code}.json`)
	expect(Object.keys(files).sort()).toEqual([...codes].sort())
	expect(codes).toHaveLength(15)
	expect(codes[0]).toBe('./en.json')
})

describe.each(LANGUAGES.map(({ code }) => code))('%s', (code) => {
	const messages = flatten(files[`./${code}.json`] ?? {})

	it('has exactly the English keys', () => {
		expect(Object.keys(messages).sort()).toEqual(Object.keys(english).sort())
	})

	it('has no empty text', () => {
		for (const [key, text] of Object.entries(messages)) expect(text.trim(), key).not.toBe('')
	})

	it('keeps the same {placeholders} as English, in every form', () => {
		for (const [key, text] of Object.entries(english)) {
			for (const form of forms(messages[key] ?? '')) {
				expect(placeholders(form), key).toEqual(placeholders(forms(text)[0]))
			}
		}
	})

	it('counts the way it is counted in this language', () => {
		expect(forms(messages['tuning.strings'])).toHaveLength(formsIn(code))
	})

	it('has no sign that means something else to the translator', () => {
		for (const [key, text] of Object.entries(messages)) {
			expect(text.replace(/\{\w+\}/g, ''), key).not.toMatch(/[{}@]/)
			if (key !== 'tuning.strings') expect(text, key).not.toContain('|')
		}
	})
})
