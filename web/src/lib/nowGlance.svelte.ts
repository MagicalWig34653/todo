import { api, type NowBlock, type OverviewNow } from './api.js';
import { liveRefresh, startLiveRefresh } from './liveRefresh.js';
import { allowRefetch, blockOf, nowEntry, serverClock } from './now.js';
import { workspace } from './workspace.svelte.js';

/**
 * "Jetzt" on the start page (card 3C50337B): one compact request (no project rows; those load when "Projekte im Überblick"
 * opens) feeds the tiles at the top and the sections below "Braucht dich". Loaded and refreshed on live hints by whoever calls `start`.
 */
class NowGlance {
	data = $state<OverviewNow | null>(null);
	now = $state(new Date());
	private lastFetchAt: number | null = null;

	/** Relative texts follow the server clock (kept running between fetches), not the device clock. */
	get ref(): Date {
		return this.data && this.lastFetchAt !== null ? serverClock(this.data.serverTime, this.lastFetchAt, this.now.getTime()) : this.now;
	}
	get block(): NowBlock | null {
		return blockOf(this.data, this.ref);
	}
	/** "Wartet auf dich" counts like the navigation badge (only what concerns this account), the other tiles come from the block. */
	get shown(): NowBlock | null {
		const block = this.block;
		if (!block) return null;
		const waiting = nowEntry(block, workspace.attention).waiting;
		return waiting === null ? block : { ...block, counts: { ...block.counts, waiting } };
	}

	private async load(): Promise<void> {
		try {
			const next = await api.overviewNow({ compact: true, limit: 10 });
			this.lastFetchAt = Date.now();
			this.data = next;
			this.now = new Date();
		} catch {
			/* the page stays usable without the tiles */
		}
	}
	private async refresh(): Promise<void> {
		if (!allowRefetch(this.lastFetchAt, Date.now(), liveRefresh.mode === 'poll' ? 'poll' : 'live')) return;
		await this.load();
	}
	/** Loads now, follows live hints and re-evaluates ages every 30 s; the returned function stops it. */
	start(): () => void {
		this.data = null;
		this.lastFetchAt = null;
		void this.load();
		const ticker = setInterval(() => (this.now = new Date()), 30_000);
		const stop = startLiveRefresh(() => this.refresh());
		return () => {
			clearInterval(ticker);
			stop();
		};
	}
}

export const nowGlance = new NowGlance();
