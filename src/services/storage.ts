/**
 * IStorage — abstracts key/value persistence so composables depend on this
 * interface rather than on `localStorage` directly (Dependency Inversion).
 */
export interface IStorage {
	get(key: string): string | null
	set(key: string, value: string): void
	remove(key: string): void
}

/** Storage can be switched off, or full: what cannot be read is not there, what cannot be written lasts until the app is closed */
function attempt<T>(work: () => T, otherwise: T): T {
	try {
		return work()
	} catch {
		return otherwise
	}
}

export const browserStorage: IStorage = {
	get: (key) => attempt(() => localStorage.getItem(key), null),
	set: (key, value) => attempt(() => localStorage.setItem(key, value), undefined),
	remove: (key) => attempt(() => localStorage.removeItem(key), undefined),
}

/**
 * Move what is saved under `oldKey` to `newKey`, for a key that was renamed, so that nothing saved
 * under the old name is lost. A value already under `newKey` is newer and wins. Once the old key
 * is gone this does nothing, so it can run on every start.
 */
export function renameKey(storage: IStorage, oldKey: string, newKey: string) {
	const value = storage.get(oldKey)
	if (value === null) return
	if (storage.get(newKey) === null) storage.set(newKey, value)
	storage.remove(oldKey)
}
