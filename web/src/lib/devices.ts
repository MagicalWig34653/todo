import type { Device, DeviceLimits, DeviceProject } from './api.js';
import { t, type MessageKey } from './i18n/index.js';

/** The two kinds of work a project can allow on a device. Agents follow once starting them there works. */
export const WORK = ['tests', 'builds'] as const;
export type Work = (typeof WORK)[number];

/** Slider positions; the values are the ones the device program accepts. */
export const SHARE_STEPS = [10, 20, 30, 40, 50, 60, 70, 80, 90];
export const DISK_STEPS = [5, 10, 20, 40, 60, 80, 100, 150, 200, 300, 400, 500, 1000, 2000];

/** Position of the highest step not above `value`. */
export function stepOf(steps: number[], value: number): number {
	return Math.max(0, steps.filter((step) => step <= value).length - 1);
}

/** "night-idle" means both conditions. The device only ever narrows its own choice. */
export const TIMES: DeviceLimits['when'][] = ['always', 'night', 'idle', 'night-idle'];

/** Before the device reported anything, nothing about its tools is known and nothing is locked for it. */
export function deviceCan(device: Pick<Device, 'recipes' | 'limits'> | undefined, work: Work): boolean {
	if (!device?.limits) return true;
	return device.recipes.some((recipe) => recipe.endsWith('-build') === (work === 'builds'));
}

export type Choice = boolean | 'mixed';

/** State of "all projects": only projects that can run the work count. */
export function allChoice(projects: DeviceProject[], work: Work): Choice {
	const possible = projects.filter((project) => project.repository);
	const on = possible.filter((project) => project[work]).length;
	return possible.length > 0 && on === possible.length ? true : on > 0 ? 'mixed' : false;
}

/** Command the device program offers to remove itself by hand. */
export const REMOVE_COMMAND = 'sudo todolino-node remove';

/** "14 s", "6 min", "2 h 5 min". */
export function duration(seconds: number): string {
	const whole = Math.max(0, Math.round(seconds));
	if (whole < 60) return `${whole} s`;
	const minutes = Math.floor(whole / 60);
	return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

export const gigabytes = (bytes: number | undefined) => Math.round((bytes ?? 0) / 1024 ** 3);

/** What a device could not delete, as it reports it (one entry per part), in words with their number. */
export function leftovers(kinds: string[]): string[] {
	return [...new Set(kinds)].map((kind) => {
		const key = `devices.left.${kind}` as MessageKey;
		return `${kinds.filter((one) => one === kind).length} × ${t(key)}`;
	});
}

export const RECIPE_NAMES: Record<string, string> = {
	'python-unittest': 'Python-Tests', 'npm-test': 'npm-Tests', 'npm-build': 'npm-Build', 'cargo-test': 'Rust-Tests',
	'cargo-build': 'Rust-Build', 'go-test': 'Go-Tests', 'go-build': 'Go-Build', 'swift-test': 'Swift-Tests', 'swift-build': 'Swift-Build'
};
const TOOL_NAMES: Record<string, string> = { python: 'Python', npm: 'Node.js', cargo: 'Rust', go: 'Go', swift: 'Swift' };

export const toolNames = (recipes: string[]) => [...new Set(recipes.map((recipe) => TOOL_NAMES[recipe.split('-')[0]] ?? recipe))].join(', ');
