/**
 * IStorage — abstracts key/value persistence so composables depend on this
 * interface rather than on `localStorage` directly (Dependency Inversion).
 */
export interface IStorage {
	get(key: string): string | null
	set(key: string, value: string): void
	remove(key: string): void
}

export const browserStorage: IStorage = {
	get: (key) => localStorage.getItem(key),
	set: (key, value) => localStorage.setItem(key, value),
	remove: (key) => localStorage.removeItem(key),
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
