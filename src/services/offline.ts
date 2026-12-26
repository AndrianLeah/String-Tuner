import { Capacitor } from '@capacitor/core'

/**
 * Keep the web app on the device, so that it opens without a connection (sw.js, written by
 * scripts/offline-plugin.ts). The Android app has its files with it already.
 */
export function registerOffline(): void {
	if (!import.meta.env.PROD || Capacitor.getPlatform() === 'android') return
	if (!('serviceWorker' in navigator)) return
	// After the page: the first visit is not slowed down
	addEventListener('load', () => {
		navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {})
	})
}
