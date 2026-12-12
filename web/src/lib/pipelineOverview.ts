import type { QueueEntry, Seat, SeatsSnapshot } from './api.js';
import type { CardRef } from './cardRef.js';
import { seatNow, waitingRef, waitsForMe } from './seatsSituation.js';

export const reportedStages = ['ready', 'work', 'waiting', 'test', 'review'] as const;
export const unavailableStages = ['merge', 'release', 'use'] as const;
export type ReportedStage = (typeof reportedStages)[number];
export type PipelineStage = ReportedStage | (typeof unavailableStages)[number];
type WorkStatus = 'working' | 'waiting' | 'stuck' | 'unknown';

export interface PipelineItem {
	id: string;
	stage: ReportedStage;
	status: WorkStatus;
	mine: boolean;
	title: string;
	project: string;
	activity: string;
	at?: string | null;
	ref: CardRef | null;
	seat?: Seat;
	queue?: QueueEntry;
}

const queueStage: Record<QueueEntry['type'], ReportedStage> = {
	folge: 'ready',
	wartet: 'waiting',
	rechenlauf: 'test',
	pruefung: 'review'
};

function identity(item: Seat | QueueEntry, kind: 'seat' | 'queue') {
	if (item.taskID) return `task:${item.taskID.toLowerCase()}`;
	// Older reports omit task IDs. A named card can still move between the two feeds.
	if (item.project && item.card) return JSON.stringify([item.project, item.card]);
	return `${kind}:${item.id}`;
}

export function pipelineItems(snapshot: SeatsSnapshot | null, userID: string | null): PipelineItem[] {
	if (!snapshot) return [];
	const items = new Map<string, PipelineItem>();
	for (const seat of snapshot.seats) {
		if (seat.state !== 'running') continue;
		const id = identity(seat, 'seat');
		if (items.has(id)) continue;
		const mine = waitsForMe(seat, userID);
		const verdict = seat.verdict?.kind;
		const status = verdict === 'stuck' || verdict === 'idle' ? 'stuck'
			: verdict === 'waiting' || seat.waitingFor ? 'waiting'
			: verdict === 'working' ? 'working' : 'unknown';
		items.set(id, {
			id, stage: 'work', status, mine, title: seat.card ?? '', project: seat.project ?? '',
			activity: seatNow(seat).now, at: seat.verdict?.since ?? seat.lastSign ?? seat.since,
			ref: waitingRef(seat), seat
		});
	}
	for (const queue of snapshot.queue ?? []) {
		const id = identity(queue, 'queue');
		if (items.has(id)) continue;
		items.set(id, {
			id, stage: queueStage[queue.type], status: queue.type === 'rechenlauf' || (queue.type === 'pruefung' && queue.reviewer?.trim()) ? 'working' : 'waiting',
			mine: queue.type === 'wartet', title: queue.card ?? '', project: queue.project ?? '',
			activity: queue.reason ?? '', at: queue.since,
			ref: queue.taskID ? { type: 'task', id: queue.taskID } : null, queue
		});
	}
	return [...items.values()];
}

export function pipelineCounts(items: PipelineItem[]) {
	const counts = { working: 0, waiting: 0, stuck: 0, unknown: 0, mine: 0, mineStuck: 0, mineWaiting: 0 };
	for (const item of items) {
		counts[item.status]++;
		if (item.mine) {
			counts.mine++;
			if (item.status === 'stuck') counts.mineStuck++;
			if (item.status === 'waiting') counts.mineWaiting++;
		}
	}
	return counts;
}

/** Store only digests, so local visit history never persists card titles, reasons, history, or project IDs. */
function digest(value: string) {
	let hash = 2166136261;
	for (let i = 0; i < value.length; i++) hash = Math.imul(hash ^ value.charCodeAt(i), 16777619);
	return (hash >>> 0).toString(36);
}

export const itemIdentity = (item: PipelineItem) => digest(item.id);
export const itemVersion = (item: PipelineItem) => digest(JSON.stringify([
	item.stage, item.status, item.mine, item.title, item.project, item.activity,
	item.seat?.waitingFor?.text, item.seat?.deadline, item.seat?.history,
	item.queue?.wish, item.queue?.deadline, item.queue?.reviewer
]));

export type PipelineVisit = { items: Record<string, string>; seenAt: string | null };
const visitKey = (userID: string) => `todo.pipeline.visit.${userID}`;

export function readPipelineVisit(userID: string): PipelineVisit | null {
	try {
		const value = JSON.parse(localStorage.getItem(visitKey(userID)) ?? 'null');
		if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
		if (value.items && typeof value.items === 'object' && !Array.isArray(value.items)) {
			return { items: value.items, seenAt: typeof value.seenAt === 'string' ? value.seenAt : null };
		}
		// Earlier versions stored only the item digests, without a visit time.
		return { items: value, seenAt: null };
	} catch {
		return null;
	}
}

export function savePipelineVisit(userID: string, items: PipelineItem[]): PipelineVisit {
	const next = {
		items: Object.fromEntries(items.map((item) => [itemIdentity(item), itemVersion(item)])),
		seenAt: new Date().toISOString()
	};
	try {
		localStorage.setItem(visitKey(userID), JSON.stringify(next));
	} catch {
		// The current visit still works without browser storage.
	}
	return next;
}
