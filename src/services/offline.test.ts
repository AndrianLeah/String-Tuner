/** The worker that opens the app without a connection, run in a make-believe browser. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { workerSource } from '../../scripts/offline-worker'
import { registerOffline } from './offline'

const platform = vi.hoisted(() => ({ name: 'web' }))
vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: () => platform.name } }))

const SCOPE = 'https://example.org/String-Tuner/'

interface FakeRequest {
	url: string
	method: string
	mode: string
}

/** Stands for the sha256 that a browser checks */
const sha256 = (body: string) => `sha256-${btoa(body)}`
/** Files as the build lists them: the address, and what is in it */
const listed = (files: Record<string, string>) =>
	Object.entries(files).map(([file, body]) => [file, sha256(body)] as const)

/** A browser with these files on the network and these caches from before */
function browser(network: Record<string, string>, before: string[] = []) {
	const stores = new Map<string, Map<string, string>>(before.map((name) => [name, new Map()]))
	const store = (name: string) => {
		if (!stores.has(name)) stores.set(name, new Map())
		const files = stores.get(name) as Map<string, string>
		return {
			async addAll(requests: Request[]) {
				const found = requests.map((r) => [r.url, network[r.url]] as const)
				found.forEach(([, body], i) => {
					const { integrity } = requests[i]
					if (body === undefined || (integrity && integrity !== sha256(body))) {
						throw new TypeError('Failed to fetch')
					}
				})
				for (const [url, body] of found) files.set(url, body)
			},
			match: async (url: string) => files.get(url),
		}
	}
	const caches = {
		open: async (name: string) => store(name),
		keys: async () => [...stores.keys()],
		delete: async (name: string) => stores.delete(name),
	}
	const listeners: Record<string, (event: unknown) => void> = {}
	const self = {
		registration: { scope: SCOPE },
		location: { origin: 'https://example.org' },
		skipWaiting: vi.fn(),
		addEventListener: (type: string, listener: (event: unknown) => void) => {
			listeners[type] = listener
		},
	}
	const fetch = vi.fn(() => Promise.reject(new TypeError('offline')))
	return {
		self,
		stores,
		run: (source: string) =>
			new Function('self', 'caches', 'fetch', source)(self, caches, fetch) as void,
		async fire(type: 'install' | 'activate') {
			let work: unknown
			listeners[type]({ waitUntil: (promise: unknown) => (work = promise) })
			await work
		},
		/** What the worker answers; undefined when it leaves the request to the browser */
		async ask(request: Partial<FakeRequest> & { url: string }) {
			let answer: unknown
			listeners.fetch({
				request: { method: 'GET', mode: 'no-cors', ...request },
				respondWith: (promise: unknown) => (answer = promise),
			})
			return await answer
		},
	}
}

const NETWORK = { [SCOPE]: 'page', [`${SCOPE}a.js`]: 'script' }
const FILES = listed({ '': 'page', 'a.js': 'script' })

describe('the offline worker', () => {
	it('install: keeps every file, and does not take over', async () => {
		const b = browser(NETWORK, ['string-tuner-v1'])
		b.run(workerSource(FILES, 'v2'))
		await b.fire('install')
		expect([...(b.stores.get('string-tuner-v2') ?? [])]).toEqual(Object.entries(NETWORK))
		expect(b.self.skipWaiting).not.toHaveBeenCalled()
		expect(b.stores.has('string-tuner-v1')).toBe(true)
	})

	it('activate: removes only its own older caches', async () => {
		const b = browser(NETWORK, ['string-tuner-v1', 'other-app', 'string-tuner-v2'])
		b.run(workerSource(FILES, 'v2'))
		await b.fire('activate')
		expect([...b.stores.keys()]).toEqual(['other-app', 'string-tuner-v2'])
	})

	it('offline: opens the page and its files from the cache', async () => {
		const b = browser(NETWORK)
		b.run(workerSource(FILES, 'v2'))
		await b.fire('install')
		expect(await b.ask({ url: SCOPE, mode: 'navigate' })).toBe('page')
		expect(await b.ask({ url: `${SCOPE}?from=home`, mode: 'navigate' })).toBe('page')
		expect(await b.ask({ url: `${SCOPE}index.html`, mode: 'navigate' })).toBe('page')
		expect(await b.ask({ url: `${SCOPE}a.js` })).toBe('script')
	})

	it('a failed download leaves the old version in place', async () => {
		const b = browser({ [SCOPE]: 'page' }, ['string-tuner-v1'])
		b.run(workerSource(FILES, 'v2'))
		await expect(b.fire('install')).rejects.toThrow()
		expect(b.stores.has('string-tuner-v1')).toBe(true)
	})

	it('a page still from the version before is a failed download, not the new version', async () => {
		const b = browser({ ...NETWORK, [SCOPE]: 'the old page' }, ['string-tuner-v1'])
		b.run(workerSource(FILES, 'v2'))
		await expect(b.fire('install')).rejects.toThrow()
		expect(b.stores.get('string-tuner-v2')?.size ?? 0).toBe(0)
	})

	it('leaves other addresses alone', async () => {
		const b = browser(NETWORK)
		b.run(workerSource(FILES, 'v2'))
		await b.fire('install')
		expect(await b.ask({ url: SCOPE, method: 'POST' })).toBeUndefined()
		expect(await b.ask({ url: 'https://elsewhere.org/a.js' })).toBeUndefined()
		expect(await b.ask({ url: `${SCOPE}lab/`, mode: 'navigate' })).toBeUndefined()
		expect(await b.ask({ url: `${SCOPE}screenshots/phone.webp` })).toBeUndefined()
		expect(await b.ask({ url: 'https://example.org/', mode: 'navigate' })).toBeUndefined()
	})
})

describe('turning it on', () => {
	afterEach(() => {
		vi.unstubAllEnvs()
		vi.unstubAllGlobals()
		platform.name = 'web'
	})

	function page(register = vi.fn(async () => {})) {
		vi.stubGlobal('navigator', { serviceWorker: { register } })
		vi.stubGlobal('addEventListener', (_type: string, loaded: () => void) => loaded())
		return register
	}

	it('on the published site, once the page has loaded', () => {
		vi.stubEnv('PROD', true)
		vi.stubEnv('BASE_URL', '/String-Tuner/')
		const register = page()
		registerOffline()
		expect(register).toHaveBeenCalledExactlyOnceWith('/String-Tuner/sw.js')
	})

	it('not in development, not in the Android app, and quietly where there is no such thing', () => {
		const register = page()
		vi.stubEnv('PROD', false)
		registerOffline()
		vi.stubEnv('PROD', true)
		platform.name = 'android'
		registerOffline()
		expect(register).not.toHaveBeenCalled()
		platform.name = 'web'
		vi.stubGlobal('navigator', {})
		expect(registerOffline).not.toThrow()
	})
})
