import { nextTick, onBeforeUnmount, onMounted, shallowReactive, type Ref } from 'vue'

// What Tab stops on: controls out of the Tab order (tabindex -1, like the unchosen segments and
// a stepper's buttons) are not, so they must not count as the first or last stop either
const FOCUSABLE = ['button:not(:disabled)', 'input:not(:disabled)', '[tabindex]']
	.map((selector) => `${selector}:not([tabindex="-1"])`)
	.join(', ')

/*
 * Back, on a phone or in a browser, closes the modal on top instead of leaving the app. For that
 * there is one entry more in the history while anything is open: Back takes that entry away, and
 * nothing else. The entry below it is marked too, because a link followed inside the page gives the
 * same event as Back.
 */
type Place = 'below' | 'open'
const placeOf = (state: unknown) => (state as { modal?: Place } | null)?.modal
interface OpenModal {
	panel: Readonly<Ref<HTMLElement | null>>
	close: () => void
}
/** The one on top last */
const openModals = shallowReactive<OpenModal[]>([])
/** The entry is being taken away by the app itself, not by the person */
let isTidying = false

function addEntry() {
	if (placeOf(history.state) === 'open') return
	history.replaceState({ ...history.state, modal: 'below' satisfies Place }, '')
	history.pushState({ modal: 'open' satisfies Place }, '')
}
function removeEntry() {
	if (isTidying || placeOf(history.state) !== 'open') return
	isTidying = true
	history.back()
}

async function onPopState() {
	const wasTidying = isTidying
	isTidying = false
	const top = openModals.at(-1)
	if (!top) return removeEntry()
	// Another one has opened while the entry of the one before was going
	if (wasTidying) return addEntry()
	if (placeOf(history.state) === undefined) return
	top.close()
	await nextTick()
	// There may be one below, or this one asks before it closes
	if (openModals.length) addEntry()
}
globalThis.addEventListener?.('popstate', () => void onPopState())

function useBack(modal: OpenModal) {
	onMounted(() => {
		openModals.push(modal)
		if (!isTidying) addEntry()
	})
	onBeforeUnmount(async () => {
		openModals.splice(openModals.indexOf(modal), 1)
		await nextTick()
		if (!openModals.length) removeEntry()
	})
}

/** Is there a modal over `element`, one it is not part of? Reactive */
export function isUnderModal(element: Element): boolean {
	const top = openModals.at(-1)
	return top !== undefined && !top.panel.value?.contains(element)
}

/**
 * What every modal does: it takes the focus when it opens, keeps Tab inside, closes with Escape and
 * with Back, and gives the focus back to where it was.
 */
export function useModal(panel: Readonly<Ref<HTMLElement | null>>, close: () => void) {
	let returnFocusTo: HTMLElement | null = null
	useBack({ panel, close })

	onMounted(async () => {
		returnFocusTo = document.activeElement instanceof HTMLElement ? document.activeElement : null
		await nextTick()
		// A child may already have taken focus; otherwise start on the modal itself
		if (!panel.value?.contains(document.activeElement)) panel.value?.focus()
	})
	onBeforeUnmount(() => returnFocusTo?.focus())

	return function onKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape') {
			event.stopPropagation()
			close()
			return
		}
		if (event.key !== 'Tab' || !panel.value) return
		const items = [...panel.value.querySelectorAll<HTMLElement>(FOCUSABLE)]
		const [first, last] = [items[0], items[items.length - 1]]
		if (!first || !last) return
		const at = document.activeElement
		if (event.shiftKey && (at === first || at === panel.value)) {
			event.preventDefault()
			last.focus()
		} else if (!event.shiftKey && at === last) {
			event.preventDefault()
			first.focus()
		}
	}
}
