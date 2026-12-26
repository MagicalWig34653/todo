import type { Machine } from './api.js';
import type { PipelineItem } from './pipelineOverview.js';

/** Running work whose report names no machine. Shown as its own node, never guessed. */
export const UNKNOWN_MACHINE = 'unknown';

export interface MachineJob {
	item: PipelineItem;
	project: string;
	/** Key of the machine; null = waits for a place on no particular machine. */
	machine: string | null;
	waiting: boolean;
	since: string | null;
}
export interface BoardProject { key: string; name: string; running: number; waiting: number }
export interface BoardNode { key: string; name: string; kind: Machine['kind'] | 'unknown'; running: number; waiting: number }

export function projectKey(item: PipelineItem): string {
	return item.seat?.projectID ?? item.queue?.projectID ?? item.project;
}

/**
 * Who runs or waits where: seats are running, `folge` entries wait for a place, any other entry that names a machine waits there.
 * Entries waiting on a person or a review are not "on a machine"; they stay in the stations below the picture.
 */
const age = (job: MachineJob) => (job.since ? Date.parse(job.since) : Infinity);

/** "Running longest": the four oldest of all work, running or waiting for a place (approved design). */
export const longestJobs = (jobs: MachineJob[]) => [...jobs].sort((a, b) => age(a) - age(b) || 0).slice(0, 4);

export function machineBoard(items: PipelineItem[], machines: Machine[]) {
	const jobs: MachineJob[] = [];
	for (const item of items) {
		const running = item.stage === 'work';
		const machine = (running ? item.seat?.machine : item.queue?.machine) ?? null;
		if (!running && item.stage !== 'ready' && !machine) continue;
		jobs.push({ item, project: projectKey(item), machine: running ? (machine ?? UNKNOWN_MACHINE) : machine, waiting: !running, since: item.at ?? null });
	}
	// Running before waiting, the longest first; entries without a start go last.
	jobs.sort((a, b) => Number(a.waiting) - Number(b.waiting) || age(a) - age(b) || 0);

	const count = (list: MachineJob[]) => ({ running: list.filter((job) => !job.waiting).length, waiting: list.filter((job) => job.waiting).length });
	const projects: BoardProject[] = [...new Map(jobs.map((job) => [job.project, job.item.project]))]
		.map(([key, name]) => ({ key, name, ...count(jobs.filter((job) => job.project === key)) }))
		.sort((a, b) => a.name.localeCompare(b.name, 'de'));
	const known = new Set(machines.map((machine) => machine.key));
	const extra = [...new Set(jobs.flatMap((job) => (job.machine && !known.has(job.machine) ? [job.machine] : [])))].sort();
	const nodes: BoardNode[] = [
		...machines.map(({ key, name, kind }) => ({ key, name, kind })),
		...extra.map((key) => ({ key, name: key, kind: 'unknown' as const }))
	].map((node) => ({ ...node, ...count(jobs.filter((job) => job.machine === node.key)) }));
	return { projects, nodes, jobs, ...count(jobs) };
}

export type MachineStatus = 'never' | 'stale' | 'diskLow' | 'ok';

export function machineStatus(machine: Machine): MachineStatus {
	if (!machine.reportedAt) return 'never';
	if (machine.stale) return 'stale';
	return machine.warning === 'disk_low' ? 'diskLow' : 'ok';
}
