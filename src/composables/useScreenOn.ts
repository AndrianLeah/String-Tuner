import { watch, type Ref } from 'vue'

/**
 * Keep the screen on while `active`: tuning takes minutes without a touch. The browser lets go
 * by itself when the page is hidden, so it is asked again when the page comes back. Where it is
 * missing or refused (low battery) nothing happens: the phone just goes dark as usual.
 */
export function useScreenOn(active: Readonly<Ref<boolean>>): void {
	let lock: WakeLockSentinel | null = null

	async function hold() {
		if (document.visibilityState !== 'visible' || (lock && !lock.released)) return
		try {
			const held = await navigator.wakeLock.request('screen')
			if (active.value) lock = held
			else await held.release()
		} catch {
			// The screen goes dark by itself: no reason to bother the player
		}
	}

	function letGo() {
		void lock?.release().catch(() => {})
		lock = null
	}

	watch(
		active,
		(now) => {
			if (typeof document === 'undefined') return
			if (now) {
				document.addEventListener('visibilitychange', hold)
				void hold()
			} else {
				document.removeEventListener('visibilitychange', hold)
				letGo()
			}
		},
		{ immediate: true },
	)
}
