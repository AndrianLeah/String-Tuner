/** The takes, kept on the phone: closing the page loses nothing. Nothing is sent anywhere. */

export interface SavedTake {
	id: string
	wav: ArrayBuffer
	sampleRate: number
	/** The loudest sample: at 1 the microphone was overdriven */
	peak: number
	recordedAt: string
}

const STORE = 'takes'

function open(): Promise<IDBDatabase> {
	return new Promise((resolve, reject) => {
		const request = indexedDB.open('string-tuner-recordings', 1)
		request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' })
		request.onsuccess = () => resolve(request.result)
		request.onerror = () => reject(request.error)
	})
}

async function run<T>(
	mode: IDBTransactionMode,
	work: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
	const db = await open()
	try {
		return await new Promise<T>((resolve, reject) => {
			const transaction = db.transaction(STORE, mode)
			const request = work(transaction.objectStore(STORE))
			// Written for good only when the transaction is complete
			transaction.oncomplete = () => resolve(request.result)
			transaction.onerror = () => reject(transaction.error)
			transaction.onabort = () => reject(transaction.error)
		})
	} finally {
		db.close()
	}
}

export const saveTake = (take: SavedTake) => run('readwrite', (store) => store.put(take))
export const savedIds = () => run('readonly', (store) => store.getAllKeys()) as Promise<string[]>
export const allTakes = () => run('readonly', (store) => store.getAll()) as Promise<SavedTake[]>
export const forgetTake = (id: string) => run('readwrite', (store) => store.delete(id))
export const forgetAll = () => run('readwrite', (store) => store.clear())
