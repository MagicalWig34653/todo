import { describe, expect, it } from 'vitest';
import { dayProgress } from '../src/lib/counts.js';
import type { Task } from '../src/lib/api.js';

const task = (status: Task['status'], dueAt?: string) => ({ status, planning: dueAt ? { dueAt } : undefined }) as Task;
const now = new Date('2026-12-22T12:00:00');

describe('dayProgress', () => {
	it('counts what is due today, done or not, plus what is overdue and still open', () => {
		const tasks = [
			task('done', '2026-12-22T09:00:00'),
			task('open', '2026-12-22T23:00:00'),
			task('open', '2026-12-20T09:00:00'),
			task('done', '2026-12-20T09:00:00'),
			task('open', '2026-12-23T09:00:00'),
			task('open')
		];
		expect(dayProgress(tasks, now)).toEqual({ done: 1, total: 3 });
	});
	it('counts overdue work that was finished today', () => {
		const late = { ...task('done', '2026-12-20T09:00:00'), updatedAt: '2026-12-22T10:00:00' } as Task;
		expect(dayProgress([late, task('open', '2026-12-20T09:00:00')], now)).toEqual({ done: 1, total: 2 });
	});
	it('is empty when nothing is due', () => {
		expect(dayProgress([task('open')], now)).toEqual({ done: 0, total: 0 });
	});
});
