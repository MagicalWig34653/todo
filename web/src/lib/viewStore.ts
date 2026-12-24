/**
 * Keeps the last views on the device (card 2ECC9F8C), so a restarted app paints at once. One account at a time: reading for
 * another account or signing out removes everything. Failures (private mode, full disk) only cost the instant first paint.
 */
export interface ViewStore {
	read(user: string): Promise<[string, unknown][]>;
	write(user: string, entries: [string, unknown][]): Promise<void>;
	clear(): Promise<void>;
}

const DB = 'todolino-views';
const TABLE = 'accounts';

function run<T>(mode: IDBTransactionMode, work: (table: IDBObjectStore) => IDBRequest): Promise<T | undefined> {
	if (typeof indexedDB === 'undefined') return Promise.resolve(undefined);
	return new Promise((resolve) => {
		const open = indexedDB.open(DB, 1);
		open.onupgradeneeded = () => open.result.createObjectStore(TABLE);
		open.onerror = () => resolve(undefined);
		open.onsuccess = () => {
			const db = open.result;
			const done = (value: T | undefined) => {
				db.close();
				resolve(value);
			};
			try {
				const tx = db.transaction(TABLE, mode);
				const request = work(tx.objectStore(TABLE));
				tx.oncomplete = () => done(request.result as T);
				tx.onerror = tx.onabort = () => done(undefined);
			} catch {
				done(undefined);
			}
		};
	});
}

export const deviceViews: ViewStore = {
	read: async (user) => (await run<[string, unknown][]>('readonly', (t) => t.get(user))) ?? [],
	write: async (user, entries) => void (await run('readwrite', (t) => t.put(entries, user))),
	clear: async () => void (await run('readwrite', (t) => t.clear()))
};
