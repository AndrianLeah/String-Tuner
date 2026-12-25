import { nextTick, onBeforeUnmount, onMounted, type Ref } from 'vue'

// What Tab stops on: controls out of the Tab order (tabindex -1, like the unchosen segments and
// a stepper's buttons) are not, so they must not count as the first or last stop either
const FOCUSABLE = ['button:not(:disabled)', 'input:not(:disabled)', '[tabindex]']
	.map((selector) => `${selector}:not([tabindex="-1"])`)
	.join(', ')

/**
 * What every modal does with the keyboard: it takes the focus when it opens, keeps Tab inside,
 * closes with Escape, and gives the focus back to where it was.
 */
export function useModal(panel: Readonly<Ref<HTMLElement | null>>, close: () => void) {
	let returnFocusTo: HTMLElement | null = null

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
