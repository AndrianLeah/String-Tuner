/**
 * The service worker's code: it keeps the whole app on the device, so that it opens without a
 * connection. `files` are addresses from the app's own folder ('' is the page itself) and
 * `version` changes whenever one of them does.
 *
 * A new version is downloaded in the background and takes over only when the app is closed and
 * opened again: the files of two versions are never mixed, and nothing changes under someone who
 * is tuning. Caches belong to the whole origin, which other sites of ours share: only those with
 * our name are touched.
 */
export function workerSource(files: readonly string[], version: string): string {
	return `const OURS = 'string-tuner-'
const CACHE = OURS + ${JSON.stringify(version)}
const HOME = self.registration.scope
const FILES = new Set(${JSON.stringify(files)}.map((file) => new URL(file, HOME).href))

self.addEventListener('install', (event) => {
	// no-cache: ask the server whether each file has changed, rather than trust the browser's copy
	const requests = [...FILES].map((url) => new Request(url, { cache: 'no-cache' }))
	event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(requests)))
})

self.addEventListener('activate', (event) => {
	const old = (name) => name.startsWith(OURS) && name !== CACHE
	event.waitUntil(
		caches.keys().then((names) => Promise.all(names.filter(old).map((name) => caches.delete(name)))),
	)
})

self.addEventListener('fetch', (event) => {
	const { method, mode, url } = event.request
	if (method !== 'GET') return
	const { origin, pathname } = new URL(url)
	const address = origin + pathname
	const file = mode === 'navigate' && address === HOME + 'index.html' ? HOME : address
	if (!FILES.has(file)) return
	event.respondWith(
		caches
			.open(CACHE)
			.then((cache) => cache.match(file))
			.then((kept) => kept || fetch(event.request)),
	)
})
`
}
