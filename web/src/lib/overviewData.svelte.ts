import { api, type CommandCard, type MilestoneWithTasks, type Task } from './api.js';
import { auth } from './auth.svelte.js';
import { directory } from './assignees.svelte.js';
import { needsDetails, type Facts, type OverviewFilter } from './overviewFilter.js';
import { workspace } from './workspace.svelte.js';

export type Load = 'loading' | 'ready' | 'error';

/**
 * What the filter of the project tab "Überblick" needs besides the cards (docs/UEBERBLICK-FILTER.md): responsibility,
 * labels and description of the cards (`GET /tasks?projectID=&includeLabels=true`, one call per project named on a card),
 * the project's milestones, and the account's labels and saved filters. All of it loads once and on reload, never while a
 * filter changes. A list that is already there stays when a later load fails.
 */
export class OverviewData {
	tasks = $state<Record<string, Task>>({});
	tasksState = $state<Load>('loading');
	/** Labels and saved filters of the account (`workspace.labels`, `workspace.filters`). */
	meta = $state<Load>('loading');
	milestones = $state<MilestoneWithTasks[]>([]);
	milestonesState = $state<Load>('loading');
	private gen = 0;
	/** Newest request per project: an older answer that arrives late is dropped. */
	private asked = new Map<string, number>();
	private seq = 0;

	/**
	 * State of what the filter needs besides the cards: the card details for responsibility of people, labels and text, and the
	 * account's labels for a label. "ready" when it needs nothing that is missing.
	 */
	detailsFor(f: OverviewFilter): Load {
		const needed: Load[] = [...(needsDetails(f) ? [this.tasksState] : []), ...(f.labelID ? [this.meta] : [])];
		return needed.includes('error') ? 'error' : needed.every((n) => n === 'ready') ? 'ready' : 'loading';
	}

	/** The assignable people of the project: `null` when this account is not asked for them. */
	peopleState(projectID: string): Load | null {
		return directory.stateOf(projectID);
	}

	reset(): void {
		this.gen++;
		this.tasks = {};
		this.tasksState = 'loading';
		this.meta = 'loading';
		this.milestones = [];
		this.milestonesState = 'loading';
		this.asked.clear();
	}

	/** Loads the cards' details of the projects, every call asks the server; the entries of a project replace the old ones. */
	async loadTasks(projectIDs: string[]): Promise<void> {
		const gen = this.gen;
		const want = [...new Set(projectIDs)];
		if (want.length === 0) return;
		const mine = ++this.seq;
		for (const id of want) this.asked.set(id, mine);
		if (this.tasksState === 'error') this.tasksState = 'loading';
		try {
			const lists = await Promise.all(want.map((id) => api.listTasks(id, true)));
			if (gen !== this.gen) return;
			const next = { ...this.tasks };
			want.forEach((id, i) => {
				if (this.asked.get(id) !== mine) return;
				for (const [key, task] of Object.entries(next)) if (task.projectID === id) delete next[key];
				for (const task of lists[i]) next[task.id] = task;
			});
			this.tasks = next;
			this.tasksState = 'ready';
		} catch {
			if (gen !== this.gen) return;
			if (this.tasksState !== 'ready') this.tasksState = 'error';
		}
	}

	async loadMeta(): Promise<void> {
		const gen = this.gen;
		if (this.meta === 'error') this.meta = 'loading';
		try {
			await workspace.reloadMeta();
			if (gen === this.gen) this.meta = 'ready';
		} catch {
			if (gen === this.gen && this.meta !== 'ready') this.meta = 'error';
		}
	}

	async loadMilestones(projectID: string): Promise<void> {
		const gen = this.gen;
		if (this.milestonesState === 'error') this.milestonesState = 'loading';
		try {
			const list = await api.milestones(projectID);
			if (gen !== this.gen) return;
			this.milestones = list;
			this.milestonesState = 'ready';
		} catch {
			if (gen === this.gen && this.milestonesState !== 'ready') this.milestonesState = 'error';
		}
	}

	/** Cards of the milestone, empty for none. */
	milestoneTasks(milestoneID: string | undefined): Set<string> {
		return new Set(milestoneID ? (this.milestones.find((m) => m.milestone.id === milestoneID)?.tasks.map((t) => t.id) ?? []) : []);
	}

	/** Builds the facts of a card; the label names of the details become ids once per pass. */
	factsOf(): (card: CommandCard) => Facts {
		const byName = new Map(workspace.labels.map((l) => [l.name, l.id]));
		return (card) => {
			const task = this.tasks[card.task.id];
			const labelIDs = new Set<string>();
			for (const name of task?.labels ?? []) {
				const id = byName.get(name);
				if (id) labelIDs.add(id);
			}
			return {
				taskID: card.task.id,
				assigneeID: task?.assigneeID ?? null,
				agent: card.agent?.claimedLabel ?? null,
				status: card.task.status,
				labelIDs,
				due: card.nextDue ?? null,
				text: [card.task.title, task?.description ?? '', card.project.name]
			};
		};
	}

	/** People of the menu: the assignable ones of the project and everybody named on a card, without the account itself. */
	people(projectID: string): { id: string; name: string }[] {
		const me = auth.user?.id;
		const found = new Map<string, string>();
		for (const p of directory.people(projectID)) found.set(p.userID, p.displayName);
		for (const task of Object.values(this.tasks)) {
			if (task.assigneeID && !found.has(task.assigneeID)) found.set(task.assigneeID, directory.label(task.projectID, task.assigneeID, task.assigneeName));
		}
		found.delete(me ?? '');
		return [...found].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, 'de'));
	}

	/** Labels that occur on the loaded cards. */
	labels(cards: CommandCard[]): { id: string; name: string }[] {
		const used = new Set<string>();
		for (const c of cards) for (const name of this.tasks[c.task.id]?.labels ?? []) used.add(name);
		return workspace.labels.filter((l) => used.has(l.name)).sort((a, b) => a.name.localeCompare(b.name, 'de'));
	}
}
