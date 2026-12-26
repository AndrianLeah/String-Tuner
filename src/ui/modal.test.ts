// @vitest-environment happy-dom
/** A phone's Back, or the browser's, closes what is on top instead of leaving the app. */
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import UiSheet from './UiSheet.vue'

/** A history as a browser keeps it; what is before the app is the page the person came from */
function installHistory() {
	const entries: unknown[] = ['the page before', null]
	let at = 1
	const go = (to: number) => {
		at = to
		window.dispatchEvent(new PopStateEvent('popstate', { state: entries[at] }))
	}
	const history = {
		get state() {
			return entries[at]
		},
		get length() {
			return entries.length
		},
		pushState(state: unknown) {
			entries.splice(++at, Infinity, state)
		},
		replaceState(state: unknown) {
			entries[at] = state
		},
		/** As in a browser, it happens a little later */
		back: () => void Promise.resolve().then(() => go(at - 1)),
	}
	vi.stubGlobal('history', history)
	return {
		/** The person's own Back */
		async back() {
			go(at - 1)
			await settle()
		},
		/** A link with something after the # opened in this page: a new entry, and the same event */
		async followLink() {
			history.pushState(null)
			go(at)
			await settle()
		},
		hasLeft: () => entries[at] === 'the page before',
	}
}
const settle = async () => {
	for (let i = 0; i < 6; i++) await nextTick()
}

/** One sheet over another, as the editor is over the list */
function open() {
	const first = ref(false)
	const second = ref(false)
	const mayClose = ref(true)
	const sheet = (title: string, close: () => void) =>
		h(UiSheet, { title, closeLabel: 'Close', onClose: close })
	const App = defineComponent(() => () => [
		first.value ? sheet('First', () => (first.value = false)) : null,
		second.value ? sheet('Second', () => (second.value = !mayClose.value)) : null,
	])
	mount(App, { attachTo: document.body })
	return { first, second, mayClose }
}

let history: ReturnType<typeof installHistory>
enableAutoUnmount(afterEach)
beforeEach(() => {
	history = installHistory()
})
afterEach(async () => {
	await settle()
	vi.unstubAllGlobals()
})

it('Back closes the one on top, then the one below, and only then leaves', async () => {
	const { first, second } = open()
	first.value = true
	await settle()
	second.value = true
	await settle()
	await history.back()
	expect([first.value, second.value]).toEqual([true, false])
	await history.back()
	expect([first.value, second.value]).toEqual([false, false])
	expect(history.hasLeft()).toBe(false)
	await history.back()
	expect(history.hasLeft()).toBe(true)
})

it('one that does not want to close, because it asks first, is still there for the next Back', async () => {
	const { first, mayClose, second } = open()
	mayClose.value = false
	second.value = true
	await settle()
	await history.back()
	expect(second.value).toBe(true)
	mayClose.value = true
	await history.back()
	expect(second.value).toBe(false)
	expect(first.value).toBe(false)
	expect(history.hasLeft()).toBe(false)
})

it('closed in any other way it leaves nothing behind: the next Back leaves the app', async () => {
	const { first } = open()
	first.value = true
	await settle()
	first.value = false
	await settle()
	expect(history.hasLeft()).toBe(false)
	await history.back()
	expect(history.hasLeft()).toBe(true)
})

it('one closed as another opens: Back closes that one', async () => {
	const { first, second } = open()
	first.value = true
	await settle()
	first.value = false
	await nextTick()
	second.value = true
	await settle()
	await history.back()
	expect(second.value).toBe(false)
	expect(history.hasLeft()).toBe(false)
})

it('a link followed inside the page is not Back', async () => {
	const { first } = open()
	first.value = true
	await settle()
	await history.followLink()
	expect(first.value).toBe(true)
	first.value = false
	await settle()
	await history.back()
	await history.back()
	expect(history.hasLeft()).toBe(true)
})
