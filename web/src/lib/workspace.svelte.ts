import { api, type ChatUnread, type ProjectMode, type ProjectPrefsChange, type CommandSummary, type Label, type Criteria, type Project, type ProjectPrefs, type SavedFilter, type Task, type Team, type TeamMembership } from './api.js';
import type { PriorityGroup } from './api.js';
import { applyMove } from './priorityList.js';
import { directory } from './assignees.svelte.js';
import { overviewFilters } from './overviewFilters.svelte.js';
import { applyReadToUnread, forYouTotal, unreadOf } from './chat.js';
import { attentionCount } from './commandCenter.js';
import { settle } from './settle.svelte.js';
import { attentionByProject, markOf } from './sidebarAttention.js';
import { inboxTasks, openCounts, todayTasks } from './counts.js';
import type { Display } from './listLogic.js';
import { KEYS, readJSON, writeJSON } from './localPrefs.js';
import { collectAll } from './planning.js';
import { sameList } from './liveRefresh.js';
import { projectColor } from './boardLogic.js';
import { forgetViews, rememberView, seenView, readStamp, viewStamp } from './viewCache.js';
import type { ReadStamp } from './planning.js';
import { forgetHandled } from './handled.js';
import { instant } from './instant.svelte.js';
import { showTasks } from './taskChanges.js';
import { descendantIDs, modeOfPrefs, MAX_APPLY_SUBPROJECTS, defaultPrefs, displayChangeToPrefs, favoriteProjects, hasLegacyState, importLegacyState, prefsToDisplay, applyPrefsChange, savePrefs } from './projectState.js';

/** The sidebar and list data as last seen, painted at once on the next start (card 2ECC9F8C). */
type Snapshot = {
	projects: Project[]; tasks: Task[]; teams: Team[]; invitations: TeamMembership[]; labels: Label[]; filters: SavedFilter[];
	prefs: Record<string, ProjectPrefs>; attention: CommandSummary | null; chatUnread: ChatUnread | null;
};

/** The account-wide list feeds counters and short lists: no descriptions, and finished cards only as far as "today" needs them. */
const LEAN = { compact: true, doneLimit: 200 };

/** Shared client state of the signed-in workspace: projects, all own tasks (for counts), teams, labels, filters. */
class Workspace {
	#projects = $state.raw<Project[]>([]);
	#shownProjects = $derived(instant.show('projects', this.#projects));
	/** All visible projects with the changes of this tab laid over them (`instant`). */
	get projects(): Project[] {
		return this.#shownProjects;
	}
	set projects(next: Project[]) {
		this.#projects = next;
	}
	/** A project the server just made or changed. */
	adoptProject(p: Project) {
		this.#projects = this.#projects.some((x) => x.id === p.id) ? this.#projects.map((x) => (x.id === p.id ? p : x)) : [...this.#projects, p];
	}
	/** Changes a project at once; `send` gets the newest version. A refusal springs back. */
	changeProject(id: string, patch: (p: Project) => Project, send: (now: Project) => Promise<Project | void>, text?: { key: string; value: string }, onrefused?: (e: unknown) => unknown) {
		return instant.run<Project[], void>('projects', {
			what: this.projects.find((p) => p.id === id)?.name ?? '',
			patch: (shown) => shown.map((p) => (p.id === id ? patch(p) : p)),
			queue: `project:${id}`,
			send: async () => {
				const now = this.#projects.find((p) => p.id === id);
				const saved = now && (await send(now));
				if (saved) this.adoptProject(saved);
			},
			refresh: [this.refreshProjects],
			text,
			onrefused
		});
	}
	refreshProjects = () => this.reloadProjects();
	/**
	 * Gives a project its place in the priority list at once (`group: null`: a sub-project counts like its parent again).
	 * Saves run one after another: every place names its predecessor, which the save before may just have moved.
	 */
	placeProject(id: string, group: PriorityGroup | null, after: string | null, onrefused?: (e: unknown) => unknown) {
		return instant.run<Project[], void>('projects', {
			what: this.projects.find((p) => p.id === id)?.name ?? '',
			patch: (shown) => (group ? applyMove(shown, id, group, after) : shown.map((p) => (p.id === id ? { ...p, priorityInherited: true } : p))),
			queue: 'priority',
			send: async () => {
				await api.putProjectPriority(id, group, after);
			},
			refresh: [this.refreshProjects],
			onrefused
		});
	}
	/** All own tasks as the server sent them; a new object whenever they changed. */
	#tasks = $state.raw<Task[]>([]);
	#shownTasks = $derived(showTasks(this.#tasks));
	/** All own tasks with the changes of this tab laid over them (`instant`): counters and lists follow a tap at once. */
	get tasks(): Task[] {
		return this.#shownTasks;
	}
	set tasks(next: Task[]) {
		this.#tasks = next;
	}
	/** The list as it was last read; views that read along with it watch this one, not every tap. */
	get tasksRead(): Task[] {
		return this.#tasks;
	}
	/** True once `tasks` came from the server, so an empty list really means "no tasks". */
	tasksLoaded = $state(false);
	teams = $state<Team[]>([]);
	/** Team to show when "Einstellungen › Teams" opens next (a team row in the project tree); TeamsView takes and clears it. */
	focusTeamID = $state<string | null>(null);
	invitations = $state<TeamMembership[]>([]);
	labels = $state<Label[]>([]);
	filters = $state<SavedFilter[]>([]);
	/** Stored display options per project (server, per account). Missing = defaults. */
	prefs = $state<Record<string, ProjectPrefs>>({});
	/** Account-wide command center counters as the server sent them, and when they were asked for. */
	#attention = $state<CommandSummary | null>(null);
	#attentionAskedAt = 0;
	/**
	 * Account-wide command center counters (open questions, pending reviews) for the sidebar badge and "N warten auf dich".
	 * Questions and reviews answered after the counters were asked for are taken off at once, so the number follows the list
	 * instead of the next reload (card 82DC34E0).
	 */
	get attention(): CommandSummary | null {
		const s = this.#attention;
		if (!s) return s;
		const q = settle.goneAfter('question:', this.#attentionAskedAt);
		const r = settle.goneAfter('review:', this.#attentionAskedAt);
		if (!q && !r) return s;
		const less = (n: number | undefined, by: number) => (n === undefined ? n : Math.max(0, n - by));
		const asked = settle.goneProjects('question:', this.#attentionAskedAt);
		const reviewed = settle.goneProjects('review:', this.#attentionAskedAt);
		const of = (ids: string[], id: string) => ids.filter((x) => x === id).length;
		const concerningByProject = s.concerningByProject?.map((e) => ({ ...e, questions: less(e.questions, of(asked, e.projectID))!, reviews: less(e.reviews, of(reviewed, e.projectID))! }));
		return { ...s, concerningByProject, openQuestions: less(s.openQuestions, q)!, pendingReviews: less(s.pendingReviews, r)!, concerningQuestions: less(s.concerningQuestions, q), concerningReviews: less(s.concerningReviews, r) };
	}
	/** Counters that just arrived; `askedAt` is when their request started (default: now). */
	setAttention(summary: CommandSummary | null, askedAt = Date.now()) {
		this.#attention = summary;
		this.#attentionAskedAt = askedAt;
	}
	/** A page that reads the counters itself (the start page); meanwhile the workspace does not ask for the same numbers. */
	#attentionFeed: (() => Promise<unknown>) | null = null;
	feedAttention(read: () => Promise<unknown>): () => void {
		this.#attentionFeed = read;
		return () => {
			if (this.#attentionFeed === read) this.#attentionFeed = null;
		};
	}
	/** Take this BEFORE the request: hands over its counters (null: failed), unless the account changed meanwhile. */
	attentionReader(): (summary: CommandSummary | null) => void {
		const gen = this.#gen;
		const askedAt = Date.now();
		return (summary) => {
			if (gen !== this.#gen) return;
			// Asked around an answer: it may or may not be in these numbers. Keep what is shown; the confirmation asks again.
			if (summary && !settle.answeredDuring(askedAt)) this.setAttention(summary, askedAt);
			this.attentionStale = !summary;
		};
	}
	/** The last reload of `attention` failed: the marks may be out of date (card 24F7DABC, acceptance round 1). */
	attentionStale = $state(false);
	/** "n neu" of the project chats over all visible projects (`GET /v1/me/chat/unread`); null until asked or on an older server. */
	chatUnread = $state<ChatUnread | null>(null);
	/** Device-local: collapsed tree nodes. */
	collapsed = $state<Record<string, boolean>>(readJSON<Record<string, boolean>>(KEYS.collapsed, {}));

	counts = $derived(openCounts(this.tasks));
	inboxCount = $derived(inboxTasks(this.tasks).length);
	todayCount = $derived(todayTasks(this.tasks).length);
	favorites = $derived(favoriteProjects(this.projects));
	attentionCount = $derived(attentionCount(this.attention));
	/** Questions and reviews waiting for this account per project, blocking ones apart (card 24F7DABC). */
	projectAttention = $derived(attentionByProject(this.attention));
	blockingCount = $derived(markOf(this.projectAttention, this.projectAttention.keys()).blocking);
	/** Number of "Für dich": waiting questions and reviews plus the conversations that concern this account. */
	forYouCount = $derived(forYouTotal(this.attentionCount, this.chatUnread));
	/** "n neu" of one project (project chat and card conversations). */
	chatUnreadOf = (projectID: string | Iterable<string>): number =>
		typeof projectID === 'string' ? unreadOf(this.chatUnread, projectID) : [...projectID].reduce((n, id) => n + unreadOf(this.chatUnread, id), 0);
	/** A conversation was opened: its count leaves the account counter at once (no reload). */
	noteChatRead(projectID: string, key: string, count: number) {
		if (this.chatUnread) this.chatUnread = applyReadToUnread(this.chatUnread, projectID, key, count);
	}
	async reloadChatUnread() {
		const gen = this.#gen;
		try {
			const next = await api.chatUnread();
			if (gen === this.#gen && JSON.stringify(next) !== JSON.stringify(this.chatUnread)) this.chatUnread = next;
		} catch {
			/* keep the old numbers; an older server has no chat counters */
		}
	}

	#saving = new Map<string, Promise<unknown>>();
	#imported = false;

	/** Distinguishes "still loading" and "load failed" from "project really does not exist" on first load. */
	projectsLoaded = $state(false);
	projectsFailed = $state(false);

	/** Bumped on every account change; answers of requests started under an older value are dropped. */
	#gen = 0;

	/** Forgets everything of the previous account (sign-out, account switch) and invalidates requests still in flight. */
	reset() {
		this.#gen++;
		directory.reset();
		overviewFilters.reset();
		forgetViews();
		forgetHandled();
		instant.reset();
		this.projects = [];
		this.tasks = [];
		this.teams = [];
		this.invitations = [];
		this.labels = [];
		this.filters = [];
		this.prefs = {};
		this.setAttention(null, 0);
		this.chatUnread = null;
		this.attentionStale = false;
		this.projectsLoaded = false;
		this.projectsFailed = false;
		this.prefsLoaded = this.prefsFresh = false;
		this.#tasksAt = 0;
		this.tasksLoaded = false;
		this.#prefsAt = 0;
		this.#metaLoaded = false;
		this.#metaLoading = null;
		this.#deferredAt = -1;
		this.#imported = false;
		this.#saving.clear();
		this.#wroteAt.clear();
		this.#inflight = 0;
	}

	constructor() {
		settle.onCounted(() => this.remember(viewStamp()));
		settle.onConfirmed(() => void this.reloadAttention());
	}

	/** Paints the workspace from the device copy; every part is still fetched again. */
	restore() {
		const s = seenView<Snapshot>('workspace');
		if (!s) return;
		[this.projects, this.tasks, this.teams, this.invitations, this.labels, this.filters] = [s.projects, s.tasks, s.teams, s.invitations, s.labels, s.filters];
		this.prefs = s.prefs;
		this.chatUnread = s.chatUnread;
		// Saved as shown, answers already taken off.
		this.setAttention(s.attention);
		this.projectsLoaded = this.tasksLoaded = this.prefsLoaded = true;
	}
	private remember(stamp: number) {
		if (!this.projectsLoaded || !this.tasksLoaded) return;
		const { teams, invitations, labels, filters, prefs, chatUnread } = this;
		// The counters as shown, not as fetched: a reload must not bring back the number from before an answer.
		rememberView('workspace', { projects: this.#projects, tasks: this.#tasks, teams, invitations, labels, filters, prefs, attention: this.attention, chatUnread } satisfies Snapshot, stamp);
	}

	async reloadProjects() {
		const gen = this.#gen;
		try {
			const projects = await api.listProjects();
			if (gen !== this.#gen) return;
			if (!sameList(this.#projects, projects)) this.#projects = projects;
			this.projectsLoaded = true;
			this.projectsFailed = false;
		} catch (e) {
			if (gen === this.#gen && !this.projectsLoaded) this.projectsFailed = true;
			throw e;
		}
	}
	async reloadTasks() {
		const gen = this.#gen;
		const asked = readStamp();
		const tasks = await api.listTasks(undefined, false, LEAN);
		if (gen !== this.#gen) return;
		this.tasksAsked = asked;
		if (!sameList(this.#tasks, tasks)) this.#tasks = tasks;
		this.#tasksAt = Date.now();
		this.tasksLoaded = true;
	}
	/** `reloadTasks` as one function: changes that ask for it together read the list once. */
	refreshTasks = () => this.reloadTasks();
	/** How the open project page reads itself; it sets this while it is on screen. */
	openProject: (() => unknown) | null = null;
	/**
	 * The project page behind an open card window defers its live refresh. Due date and priority carry no version that would
	 * tell an older copy apart, so whoever saves them asks for the page here.
	 */
	refreshOpenProject = () => this.openProject?.();
	#tasksAt = 0;
	/** When the request behind `tasks` started; not reactive. */
	tasksAsked: ReadStamp = { at: 0, writes: 0 };
	/** Opening a list view: the live refresh keeps `tasks` current, so only a missing or old copy is fetched again. */
	async ensureTasks(maxAgeMs = 30_000) {
		if (this.#tasksAt > 0 && Date.now() - this.#tasksAt < maxAgeMs) return;
		await this.reloadTasks();
	}
	/**
	 * Starts the reads the first screen needs while the session check is still running (same requests as `reloadAll`). Teams,
	 * labels, filters and the badge are not primed: they load after the first content (card 2DAB7BBE).
	 */
	prime() {
		api.prime([
			() => api.listProjects(),
			() => api.listProjectPrefs(true),
			() => api.getPreferences()
		]);
	}
	/** The big list starts only once the session is confirmed, so it does not slow down that answer on a thin connection. */
	primeTasks() {
		api.prime([() => api.listTasks(undefined, false, LEAN)]);
	}
	async reloadTeams() {
		const gen = this.#gen;
		const [teams, invitations] = await Promise.all([api.listTeams(), api.teamInvitations()]);
		if (gen !== this.#gen) return;
		[this.teams, this.invitations] = [teams, invitations];
	}
	async reloadMeta() {
		const gen = this.#gen;
		const [labels, filters] = await Promise.all([collectAll((c) => api.shareNext(() => api.listLabels(c))), collectAll((c) => api.listFilters(c))]);
		if (gen !== this.#gen) return;
		[this.labels, this.filters] = [labels, filters];
		this.#metaLoaded = true;
	}
	/** The one way to save, change and delete a saved filter: search and overview both call these, so both lists stay equal. */
	async saveFilter(name: string, criteria: Criteria): Promise<SavedFilter> {
		const created = await api.createFilter(name, criteria);
		this.filters = [...this.filters, created];
		return created;
	}
	async changeFilter(f: SavedFilter, changes: { name?: string; criteria?: Criteria }): Promise<SavedFilter> {
		const updated = await api.updateFilter(f, changes);
		this.filters = this.filters.map((x) => (x.id === updated.id ? updated : x));
		return updated;
	}
	async removeFilter(id: string): Promise<void> {
		await api.deleteFilter(id);
		this.filters = this.filters.filter((x) => x.id !== id);
	}
	#metaLoaded = false;
	#metaLoading: Promise<void> | null = null;
	/** Labels are loaded after the first content; anything that needs them (quick add parses `@label`) waits for them here. */
	ensureMeta(): Promise<void> {
		if (this.#metaLoaded) return Promise.resolve();
		const run = (this.#metaLoading ??= this.reloadMeta().finally(() => {
			this.#metaLoading = null;
		}));
		// A failed load must not block adding a task; the caller then works with what it has.
		return run.catch(() => undefined);
	}
	/** Cheap list-view call: only the summary is used. A failure keeps the old marks but says so (`attentionStale`). */
	async reloadAttention() {
		if (this.#attentionFeed) return void (await this.#attentionFeed());
		const take = this.attentionReader();
		try {
			take((await api.commandCenter({ scope: 'account', view: 'list', limit: 1, updatesLimit: 1 })).summary);
		} catch {
			take(null);
		}
	}
	/**
	 * Silent live refresh of everything the sidebar and the list views show. Each part is only assigned when it changed,
	 * so unchanged data causes no re-render; failures keep the cached values.
	 */
	async refreshLive() {
		const gen = this.#gen;
		const asked = readStamp();
		const askedAt = asked.at;
		const stamp = viewStamp();
		const feeds = !!this.#attentionFeed;
		const was = { p: this.#projects, t: this.#tasks, m: this.teams, i: this.invitations };
		const [projects, tasks, teams, summary] = await Promise.allSettled([
			api.listProjects(),
			api.listTasks(undefined, false, LEAN),
			Promise.all([api.listTeams(), api.teamInvitations()]),
			feeds ? null : api.commandCenter({ scope: 'account', view: 'list', limit: 1, updatesLimit: 1 }),
			this.refreshPrefsIfChanged(),
			this.reloadChatUnread()
		]);
		if (gen !== this.#gen) return;
		if (projects.status === 'fulfilled' && this.#projects === was.p && !sameList(this.#projects, projects.value)) this.#projects = projects.value;
		if (tasks.status === 'fulfilled' && this.#tasks === was.t) {
			this.tasksAsked = asked;
			if (!sameList(this.#tasks, tasks.value)) this.#tasks = tasks.value;
			this.#tasksAt = Date.now();
		this.tasksLoaded = true;
		}
		if (teams.status === 'fulfilled' && this.teams === was.m && this.invitations === was.i) {
			if (!sameList(this.teams, teams.value[0])) this.teams = teams.value[0];
			if (!sameList(this.invitations, teams.value[1])) this.invitations = teams.value[1];
		}
		if (summary.status === 'fulfilled' && summary.value && !settle.answeredDuring(askedAt)) {
			if (JSON.stringify(this.#attention) !== JSON.stringify(summary.value.summary)) this.#attention = summary.value.summary;
			this.#attentionAskedAt = askedAt;
		}
		if (!feeds && this.attentionStale !== (summary.status === 'rejected')) this.attentionStale = summary.status === 'rejected';
		this.remember(stamp);
	}
	private async refreshPrefsIfChanged() {
		if (this.#inflight > 0) return;
		const gen = this.#gen;
		try {
			const startedAt = this.#writeSeq;
			const { items } = await api.listProjectPrefs(true);
			if (this.#inflight > 0 || gen !== this.#gen) return;
			const next = Object.fromEntries(items.map((p) => [p.projectID, p]));
			for (const [id, seq] of this.#wroteAt) if (seq > startedAt && this.prefs[id]) next[id] = this.prefs[id];
			if (JSON.stringify(next) !== JSON.stringify(this.prefs)) this.prefs = next;
		} catch {
			/* keep the cached prefs */
		}
	}
	/** Re-reads prefs (derived modes change when agents/bindings appear) unless a local write is still in flight. */
	async refreshPrefs(maxAgeMs = 0) {
		if (this.#inflight > 0) return;
		if (maxAgeMs > 0 && Date.now() - this.#prefsAt < maxAgeMs) return;
		try {
			await this.reloadPrefs();
		} catch {
			/* keep the cached prefs */
		}
	}
	async reloadPrefs() {
		const gen = this.#gen;
		const startedAt = this.#writeSeq;
		const { items } = await api.listProjectPrefs(true);
		if (gen !== this.#gen) return;
		const next = Object.fromEntries(items.map((p) => [p.projectID, p]));
		// A project written locally after this read started: the answer may predate that write (the server handles both at once),
		// so keep the optimistic entry. Everything else is taken over.
		for (const [id, seq] of this.#wroteAt) if (seq > startedAt && this.prefs[id]) next[id] = this.prefs[id];
		this.prefs = next;
		this.prefsLoaded = this.prefsFresh = true;
		this.#prefsAt = Date.now();
	}
	/** Everything the sidebar shows; failures of the optional parts must not break the app. */
	async reloadAll() {
		// What the first screen needs starts at once; each part renders when it arrives. Teams, labels, filters and the badge
		// follow once nothing else is outstanding (card 2DAB7BBE: 16 to 20 calls on a cold open).
		const first = Promise.allSettled([this.reloadPrefs()]);
		await Promise.all([this.reloadProjects(), this.reloadTasks()]);
		await first;
		await this.importLegacy();
		void this.loadDeferred();
	}
	#deferredAt = -1;
	/** Teams, invitations, labels, filters and the sidebar badge: not needed for the first content, loaded when the page is quiet. */
	async loadDeferred() {
		const gen = this.#gen;
		if (this.#deferredAt === gen) return;
		this.#deferredAt = gen;
		await api.whenQuiet();
		if (gen !== this.#gen) return;
		const stamp = viewStamp();
		await Promise.allSettled([this.reloadTeams(), this.ensureMeta(), this.#attentionFeed ? null : this.reloadAttention(), this.reloadChatUnread()]);
		if (gen === this.#gen) this.remember(stamp);
	}

	/** Moves values that older PWA versions kept in localStorage to the server, once per start while any remain. */
	async importLegacy() {
		if (this.#imported) return;
		this.#imported = true;
		const gen = this.#gen;
		try {
			if (!hasLegacyState(localStorage)) return;
			const result = await importLegacyState(api, localStorage, this.projects, Object.values(this.prefs));
			if (gen !== this.#gen) return;
			if (result.favorites + result.descriptions + result.display > 0) {
				await Promise.allSettled([this.reloadProjects(), this.reloadPrefs()]);
			}
		} catch {
			/* storage unavailable: nothing to import */
		}
	}

	isFavorite = (id: string) => !!this.projects.find((p) => p.id === id)?.isFavorite;
	toggleFavorite(id: string) {
		const on = !this.isFavorite(id);
		return this.changeProject(id, (p) => ({ ...p, isFavorite: on }), async () => {
			await (on ? api.putFavorite(id) : api.deleteFavorite(id));
		});
	}

	colorOf = (id: string | null | undefined) => projectColor(id, this.projects.find((p) => p.id === id)?.color);

	displayOf(id: string): Display {
		return prefsToDisplay(this.prefs[id]);
	}
	/**
	 * Optimistic: the UI changes immediately, the PATCH follows. Writes per project run one after another so a quick
	 * second click does not conflict with the first one's revision; a foreign revision conflict is resolved in `savePrefs`.
	 */
	setDisplay(id: string, changes: Partial<Display>) {
		return this.setPrefs(id, displayChangeToPrefs(changes));
	}
	/** Classic (plain todo list/board) or management (overview, agents, sync) view of a project for this account. */
	/** False until the first prefs load; until then nothing is hidden (a failed load must not hide agent work). */
	prefsLoaded = $state(false);
	/** False while the preferences on screen are the ones restored from the device. */
	prefsFresh = $state(false);
	modeOf = (id: string | null | undefined): ProjectMode => (id && this.prefsLoaded ? modeOfPrefs(this.prefs[id]) : 'management');
	setMode(id: string, mode: ProjectMode) {
		return this.setPrefs(id, { mode });
	}
	/** Sub-projects the mode switch can be applied to in one go; `null` when the tree is too large. */
	subprojectsForMode(id: string): string[] | null {
		const ids = descendantIDs(this.projects, id);
		return ids.length <= MAX_APPLY_SUBPROJECTS ? ids : null;
	}
	async setModeWithSubprojects(id: string, mode: ProjectMode) {
		const ids = this.subprojectsForMode(id);
		if (!ids) throw new Error('too_many_subprojects');
		for (const pid of [id, ...ids]) await this.setMode(pid, mode);
	}
	#inflight = 0;
	#prefsAt = 0;
	/** Counts local preference writes; `#wroteAt` remembers per project when the last one reached the server (see `reloadPrefs`). */
	#writeSeq = 0;
	#wroteAt = new Map<string, number>();
	async setPrefs(id: string, change: ProjectPrefsChange) {
		// Until the server has this write, every read may predate it.
		this.#wroteAt.set(id, Infinity);
		this.prefs = { ...this.prefs, [id]: applyPrefsChange(this.prefs[id] ?? defaultPrefs(id), change) };
		const gen = this.#gen;
		const run = async () => {
			if (gen !== this.#gen) return;
			const base = this.prefs[id] ?? defaultPrefs(id);
			const saved = await savePrefs(api, base, change);
			if (gen !== this.#gen) return;
			// Keep any newer optimistic fields the user changed meanwhile; only adopt the revision.
			this.prefs = { ...this.prefs, [id]: { ...this.prefs[id], revision: saved.revision, updatedAt: saved.updatedAt } };
			// The state kept on the device must know the choice, or the next start shows the old view first.
			if (this.projectsLoaded && this.tasksLoaded) this.remember(viewStamp());
		};
		const previous = this.#saving.get(id) ?? Promise.resolve();
		this.#inflight++;
		const next = previous.catch(() => undefined).then(run).finally(() => {
			if (gen === this.#gen) this.#inflight--;
			if (this.#saving.get(id) === next) this.#wroteAt.set(id, ++this.#writeSeq);
		});
		this.#saving.set(id, next);
		try {
			await next;
		} catch (e) {
			if (gen === this.#gen) await this.reloadPrefs().catch(() => undefined);
			throw e;
		}
	}

	toggleCollapsed(id: string) {
		this.collapsed = { ...this.collapsed, [id]: !this.collapsed[id] };
		writeJSON(KEYS.collapsed, this.collapsed);
	}
}

export const workspace = new Workspace();
