import { describe, expect, it } from 'vitest';
import type { Machine, SeatsSnapshot } from '../src/lib/api.js';
import { pipelineItems } from '../src/lib/pipelineOverview.js';
import { longestJobs, machineBoard, machineStatus, UNKNOWN_MACHINE, type MachineJob } from '../src/lib/machines.js';

const machine = (key: string, extra: Partial<Machine> = {}): Machine => ({ key, name: key.toUpperCase(), kind: 'server', stale: false, capabilities: [], ...extra });
const snapshot = {
	updatedAt: '2026-12-26T10:00:00Z', stale: false, header: {},
	seats: [
		{ id: 'claude-1', kind: 'claude', state: 'running', project: 'Alpha', card: 'First', machine: 'mac', since: '2026-12-26T09:00:00Z' },
		{ id: 'claude-2', kind: 'claude', state: 'running', project: 'Beta', card: 'Second', since: '2026-12-26T09:30:00Z' },
		{ id: 'claude-3', kind: 'claude', state: 'free' }
	],
	queue: [
		{ id: 'q1', type: 'folge', project: 'Alpha', card: 'Third' },
		{ id: 'q2', type: 'rechenlauf', project: 'Gamma', card: 'Fourth', machine: 'github' },
		{ id: 'q3', type: 'wartet', project: 'Delta', card: 'On a person' }
	]
} as unknown as SeatsSnapshot;
const machines = [machine('mac'), machine('github', { kind: 'cloud' })];

describe('machine board', () => {
	const board = machineBoard(pipelineItems(snapshot, null), machines);

	it('counts what runs and what waits', () => {
		expect([board.running, board.waiting]).toEqual([2, 2]);
	});
	it('places each job on its machine and says unknown where the report names none', () => {
		const where = Object.fromEntries(board.jobs.map((job) => [job.item.title, [job.machine, job.waiting]]));
		expect(where).toEqual({ First: ['mac', false], Second: [UNKNOWN_MACHINE, false], Third: [null, true], Fourth: ['github', true] });
	});
	it('adds the unknown machine only when something runs there', () => {
		expect(board.nodes.map((node) => node.key)).toEqual(['mac', 'github', UNKNOWN_MACHINE]);
		expect(machineBoard([], machines).nodes.map((node) => node.key)).toEqual(['mac', 'github']);
	});
	it('lists only projects that run or wait for a machine', () => {
		expect(board.projects.map((project) => [project.name, project.running, project.waiting])).toEqual([['Alpha', 1, 1], ['Beta', 1, 0], ['Gamma', 0, 1]]);
	});
	it('shows the longest running job first', () => {
		expect(board.jobs[0].item.title).toBe('First');
	});
});

describe('longest jobs', () => {
	const job = (since: string | null, waiting: boolean) => ({ since, waiting }) as MachineJob;

	it('takes the four oldest, waiting ones included; entries without a start go last', () => {
		const jobs = [job(null, false), job('2026-01-01T10:00:00Z', false), job('2026-01-01T11:00:00Z', false), job('2026-01-01T09:00:00Z', true), job('2026-01-01T12:00:00Z', false)];
		expect(longestJobs(jobs).map((entry) => entry.since)).toEqual(['2026-01-01T09:00:00Z', '2026-01-01T10:00:00Z', '2026-01-01T11:00:00Z', '2026-01-01T12:00:00Z']);
	});
});

describe('machine status', () => {
	it('is honest about missing and old reports', () => {
		expect(machineStatus(machine('a'))).toBe('never');
		expect(machineStatus(machine('a', { reportedAt: '2026-12-26T09:00:00Z', stale: true }))).toBe('stale');
		expect(machineStatus(machine('a', { reportedAt: '2026-12-26T10:00:00Z', warning: 'disk_low' }))).toBe('diskLow');
		expect(machineStatus(machine('a', { reportedAt: '2026-12-26T10:00:00Z' }))).toBe('ok');
	});
});
