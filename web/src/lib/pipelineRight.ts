/** Right half of the pipeline (card 76496935, contracts/seats.yaml 1.8.0): pure reading of what the orchestrator reported. */
import type { PipelineStep, SeatsSnapshot } from './api.js';
import type { PipelineItem, PipelineStage } from './pipelineOverview.js';

/** Without any of the new values the right half says "Noch keine Meldung" instead of "Leer". */
export function isReported(snapshot: SeatsSnapshot | null, stage: string): boolean {
	if (!snapshot) return false;
	if (stage === 'release') return snapshot.releases !== undefined;
	if (stage === 'use') return snapshot.deployments !== undefined;
	if (stage !== 'merge') return true;
	return snapshot.releases !== undefined || snapshot.deployments !== undefined || (snapshot.queue ?? []).some((entry) => entry.station);
}

export interface StationJam { count: number; since: number | null; reason: string }

/** A station is jammed when an entry there hangs, or when the orchestrator says so for the station. */
export function stationJam(snapshot: SeatsSnapshot | null, items: readonly PipelineItem[], stage: PipelineStage, project: string): StationJam | null {
	const stuck = items.filter((item) => item.stage === stage && item.status === 'stuck');
	const reported = (snapshot?.jams ?? []).filter((jam) => jam.station === stage &&
		(!project || (!jam.project && !jam.projectID) || jam.projectID === project || jam.project === project));
	if (!stuck.length && !reported.length) return null;
	const times = [...stuck.map((item) => item.at), ...reported.map((jam) => jam.since)]
		.map((at) => (at ? Date.parse(at) : NaN)).filter(Number.isFinite);
	return {
		count: stuck.length,
		since: times.length ? Math.min(...times) : null,
		reason: reported[0]?.reason ?? stuck[0]?.activity ?? ''
	};
}

export const trailSteps = (trail: readonly PipelineStep[] | null | undefined) =>
	(trail ?? []).map((step) => ({ station: step.station, at: step.at, result: step.result ?? null }));

/** Edges of the pile under a jammed station: one more from 2, 3 and 5 hanging entries. */
export const stackLevel = (count: number) => (count >= 5 ? 3 : count >= 3 ? 2 : count >= 2 ? 1 : 0);
