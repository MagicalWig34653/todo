import { onMount } from 'svelte';
import { api, ApiError, type SeatsResponse } from './api.js';
import { auth } from './auth.svelte.js';
import { liveRefresh, startLiveRefresh } from './liveRefresh.js';
import { allowRefetch, serverClock } from './now.js';
import { forgetView, rememberView, seenView, viewStamp } from './viewCache.js';

let inflight: { stamp: number; read: Promise<SeatsResponse> } | null = null;
/** Mounted readers; with the last one gone (account change) nothing may be shared any more. */
let readers = 0;
/** The rail gauge and an open page ask at the same moment: one request answers both, unless something was written since. */
function readSeats(stamp: number) {
	if (inflight?.stamp !== stamp) {
		const read = api.seats().finally(() => {
			if (inflight?.read === read) inflight = null;
		});
		inflight = { stamp, read };
	}
	return inflight.read;
}

/** The same account-scoped response and clock back Places, Pipeline and the rail gauge. `deferred`: the caller starts the first read. */
export function useSeatsData({ deferred = false } = {}) {
	const cached = seenView<{ data: SeatsResponse; at: number }>('seats');
	const userID = auth.user?.id;
	let data = $state<SeatsResponse | null>(cached?.data ?? null);
	let fetchedAt = $state<number | null>(cached?.at ?? null);
	let now = $state(Date.now());
	let loading = $state(!cached);
	let failed = $state(false);
	/** An answer has arrived since the view opened; until then a kept empty one proves nothing. */
	let fresh = $state(false);
	let active = false;
	let pending: Promise<void> | null = null;
	let reload = false;

	const ref = $derived(data && fetchedAt !== null ? serverClock(data.serverTime, fetchedAt, now) : new Date(now));
	const current = () => active && userID === auth.user?.id;

	async function fetchSeats() {
		const stamp = viewStamp();
		try {
			const next = await readSeats(stamp);
			if (!current()) return;
			if (stamp !== viewStamp()) {
				reload = true;
				return;
			}
			now = Date.now();
			fetchedAt = now;
			rememberView('seats', { data: next, at: now }, stamp);
			data = next;
			failed = false;
			fresh = true;
		} catch (error) {
			if (!current()) return;
			if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
				data = null;
				forgetView('seats');
			}
			failed = true;
		} finally {
			if (current() && !reload) loading = false;
		}
	}

	function load() {
		if (pending) {
			reload = true;
			return pending;
		}
		if (!data) loading = true;
		pending = (async () => {
			do {
				reload = false;
				await fetchSeats();
			} while (reload && current());
		})().finally(() => (pending = null));
		return pending;
	}

	function update(fields: Partial<SeatsResponse>) {
		if (current() && data) data = { ...data, ...fields };
	}

	onMount(() => {
		active = true;
		readers++;
		if (!deferred) void load();
		const unsubscribe = startLiveRefresh(() => {
			if (allowRefetch(fetchedAt, Date.now(), liveRefresh.mode === 'poll' ? 'poll' : 'live')) return load();
		});
		const ticker = setInterval(() => (now = Date.now()), 15_000);
		return () => {
			active = false;
			unsubscribe();
			clearInterval(ticker);
			if (--readers === 0) inflight = null;
		};
	});

	return {
		get data() { return userID === auth.user?.id ? data : null; },
		get ref() { return ref; },
		get failed() { return failed; },
		get fresh() { return fresh; },
		get loading() { return loading; },
		load,
		update
	};
}
