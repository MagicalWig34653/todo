<script lang="ts">
	import { LockNote } from '#lib/components/ui/lock-note/index.js';
	import { needSentence } from '#lib/lockSentences.js';
	import { tick } from 'svelte';
	import type { Project } from '#lib/api.js';
	import { selfAndDescendants, type ProjectNode, flatten, buildTree, planDrop, visibleParent, type DropPlan, type DropZone } from '#lib/projectTree.js';
	import { rowOf } from '#lib/priorityList.js';
	import { ui } from '#lib/ui.svelte.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import { cn } from '#lib/utils.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Select } from '#lib/components/ui/select/index.js';
	import Popover from './app/Popover.svelte';
	import MenuItem from './app/MenuItem.svelte';
	import Self from './ProjectItem.svelte';
	import AttentionMark from './AttentionMark.svelte';
	import NewMark from './chat/NewMark.svelte';
	import { markOf, capCount } from '#lib/sidebarAttention.js';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import Ellipsis from '@lucide/svelte/icons/ellipsis';
	import Star from '@lucide/svelte/icons/star';
	import Users from '@lucide/svelte/icons/users';
	import { contextMenu, type Point } from '#lib/contextMenu.js';
	import { can, isOwner, roleOf } from '#lib/access.js';

	interface Props {
		node: ProjectNode;
		all: Project[];
		selectedID: string | null;
		depth?: number;
		/** Favorites list renders flat rows without children. */
		flat?: boolean;
		onselect: (id: string) => void;
		onrename: (p: Project, name: string) => Promise<boolean>;
		onadd: (parentID: string, name: string) => Promise<boolean>;
		onmove: (p: Project, parentID: string | null) => Promise<boolean>;
		ondelete: (p: Project) => Promise<boolean>;
		onshare: (p: Project) => void;
		onfavorite: (p: Project) => void;
		/** Persist a new place among the siblings (own order) or under another parent (shared tree). */
		onreorder: (p: Project, plan: DropPlan) => Promise<boolean>;
	}
	let { node, all, selectedID, depth = 0, flat = false, onselect, onrename, onadd, onmove, ondelete, onshare, onfavorite, onreorder }: Props = $props();

	type Mode = 'none' | 'rename' | 'sub' | 'move' | 'delete';
	let mode = $state<Mode>('none');
	let text = $state('');
	let menuOpen = $state(false);
	let menuAt = $state<Point | null>(null);

	const project = $derived(node.project);
	const collapsed = $derived(!!workspace.collapsed[project.id]);
	const count = $derived(workspace.counts.get(project.id) ?? 0);
	const openTasks = $derived(count === 1 ? t('sidebar.openTasks.one') : t('sidebar.openTasks', { count }));
	/** Own questions and reviews; a collapsed parent also shows those of its hidden sub-projects (card 24F7DABC). */
	const mark = $derived(markOf(workspace.projectAttention, !flat && collapsed && node.children.length > 0 ? selfAndDescendants(all, project.id) : [project.id]));
	/** "n neu" of the project chat and its card conversations (same hidden sub-projects rule as the mark). */
	const chatNew = $derived(workspace.chatUnreadOf(!flat && collapsed && node.children.length > 0 ? selfAndDescendants(all, project.id) : [project.id]));
	const fav = $derived(!!project.isFavorite);
	const mine = $derived(isOwner(project));
	const role = $derived(roleOf(project));
	/** Disabled menu entries explain which role is missing instead of vanishing. */
	const needManage = $derived(can(role, 'editProject') ? undefined : needSentence(project, 'manage'));
	const needOwner = $derived(mine ? undefined : t('share.transferNotAllowed'));
	/** Only sub-projects can choose: count like the parent (no row of their own in the priority list) or not. */
	const subproject = $derived(visibleParent(all, project) !== null);
	function toggleOwnPlace() {
		const anchor = rowOf(all, project.id);
		if (project.priorityInherited && anchor) void workspace.placeProject(project.id, project.priorityGroup!, anchor);
		else void workspace.placeProject(project.id, null, null);
	}
	let zone = $state<DropZone | null>(null);
	const targets = $derived.by(() => {
		const blocked = selfAndDescendants(all, project.id);
		return flatten(buildTree(all)).filter((x) => !blocked.has(x.project.id));
	});

	/** Focus and select the name field as soon as the form appears (rename keeps the old name selected). */
	function focusFirst(node: HTMLElement) {
		const input = node.querySelector('input');
		input?.focus();
		input?.select();
	}

	function open(next: Mode) {
		mode = next;
		text = next === 'rename' ? project.name : '';
	}

	async function submit(e: Event) {
		e.preventDefault();
		const name = text.trim();
		if (!name) return;
		if (mode === 'sub') {
			if (await waitFor(() => onadd(project.id, name))) mode = 'none';
			return;
		}
		// The new name stands in the row at once; a refused one comes back into the field.
		mode = 'none';
		if (!(await onrename(project, name)) && mode === 'none') {
			mode = 'rename';
			text = name;
		}
	}

	/**
	 * Crowded row (acceptance round 5): the project name says where something waits and is never cut for the task count.
	 * When name, owner icon and mark do not fit beside the count, the count gives way completely (no half number); its words
	 * stay in the tooltip and for the screen reader. Measured against the natural widths, so showing or hiding the count
	 * does not flip the decision back.
	 */
	let crowded = $state(false);
	/** Still no room without the count: the two numbers of the mark become one and "n neu" the bare number (words in the tooltip). */
	let tight = $state(false);
	/** Not even then: the owner icon goes, the heading says "Mit mir geteilt". */
	let bare = $state(false);
	let countWidth = 0;
	/** Widths of the marks as long as they are written out; needed to find the way back. */
	const full: Record<string, number> = {};
	let measureRow = () => {};
	// Other numbers have other widths: start again written out. All of it happens before the next paint.
	$effect(() => {
		void [mark.count, mark.blocking, mark.deploys, chatNew];
		tight = false;
		bare = false;
		void tick().then(() => measureRow());
	});
	function fitRow(row: HTMLElement) {
		const measure = () => {
			const name = row.querySelector<HTMLElement>('[data-testid=project-name]');
			const count = row.querySelector<HTMLElement>('[data-testid=project-count]');
			if (!name) return;
			const btn = name.parentElement!;
			if (!count) countWidth = 0;
			else if (!crowded) countWidth = count.getBoundingClientRect().width + parseFloat(getComputedStyle(count).marginLeft || '0');
			const kids = [...btn.children] as HTMLElement[];
			const id = (k: HTMLElement) => k.dataset.testid ?? '';
			const drawn = (k: HTMLElement) => k.getBoundingClientRect().width;
			if (!tight) for (const k of kids) full[id(k)] = drawn(k);
			const gap = parseFloat(getComputedStyle(btn).columnGap || '0') || 0;
			// The owner may shrink to its icon (14 px), so it needs only that much.
			const sum = (mark: (k: HTMLElement) => number) =>
				kids.reduce((w, k) => w + (k === name ? name.scrollWidth : id(k) === 'shared-marker' ? 14 : mark(k)), gap * (kids.length - 1));
			const need = sum((k) => full[id(k)] ?? drawn(k));
			/** What is there when the count has gone. */
			const room = btn.clientWidth - parseFloat(getComputedStyle(btn).paddingLeft || '0') + (crowded ? 0 : countWidth);
			bare = tight && sum(drawn) > room + 0.5;
			const shortened = tight;
			tight = need > room + 0.5;
			crowded = need > room - countWidth + 0.5;
			if (tight && !shortened) void tick().then(measure);
		};
		measureRow = measure;
		const ro = new ResizeObserver(() => measure());
		ro.observe(row);
		const mo = new MutationObserver(() => measure());
		mo.observe(row, { subtree: true, childList: true, characterData: true });
		document.fonts?.ready.then(measure);
		measure();
		return { destroy: () => (ro.disconnect(), mo.disconnect()) };
	}

	/** Row thirds: top = before, bottom = after, middle = as child. */
	function zoneAt(e: DragEvent): DropZone {
		const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
		const y = (e.clientY - r.top) / r.height;
		return y < 0.3 ? 'before' : y > 0.7 ? 'after' : 'into';
	}
	function dragover(e: DragEvent) {
		const id = ui.dragProjectID;
		if (flat || !id) return;
		const z = zoneAt(e);
		if (!planDrop(all, id, project.id, z)) {
			zone = null;
			return;
		}
		e.preventDefault();
		if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
		zone = z;
	}
	async function drop(e: DragEvent) {
		const id = ui.dragProjectID;
		const z = zone ?? zoneAt(e);
		zone = null;
		ui.dragProjectID = null;
		if (flat || !id) return;
		const plan = planDrop(all, id, project.id, z);
		const dragged = all.find((p) => p.id === id);
		if (!plan || !dragged) return;
		e.preventDefault();
		if (z === 'into' && workspace.collapsed[project.id]) workspace.toggleCollapsed(project.id);
		await onreorder(dragged, plan);
	}

	/** Moving, deleting and new sub-projects wait for the server; the pressed key shows it. */
	let busy = $state(false);
	async function waitFor(action: () => Promise<boolean>) {
		if (busy) return false;
		busy = true;
		try {
			return await action();
		} finally {
			busy = false;
		}
	}
	async function moveTo(value: string) {
		if (await waitFor(() => onmove(project, value === '' ? null : value))) mode = 'none';
	}
</script>

<li data-testid="project-item">
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div
		class={cn(
			'group tactile-row flex items-center rounded-[0.75rem] pr-[9px] pl-[9px] font-medium max-xl:pr-1',
			selectedID === project.id ? 'bg-accent font-semibold' : 'hover:bg-accent',
			zone === 'before' && 'before:bg-foreground before:absolute before:inset-x-1 before:-top-px before:h-0.5 before:rounded',
			zone === 'after' && 'after:bg-foreground after:absolute after:inset-x-1 after:-bottom-px after:h-0.5 after:rounded',
			zone === 'into' && 'ring-foreground ring-2 ring-inset',
			ui.dragProjectID === project.id && 'opacity-50'
		)}
		use:fitRow
		{@attach contextMenu((at) => ((menuAt = at), (menuOpen = true)))}
		draggable={flat ? undefined : 'true'}
		data-drop-zone={zone ?? undefined}
		ondragstart={(e) => {
			ui.dragProjectID = project.id;
			e.dataTransfer?.setData('text/plain', project.id);
			if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
		}}
		ondragend={() => {
			ui.dragProjectID = null;
			zone = null;
		}}
		ondragover={dragover}
		ondragleave={(e) => {
			if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node | null)) zone = null;
		}}
		ondrop={drop}
		style:padding-left="{depth * 14 + 9}px"
	>
		<!-- One place for the colour: a dot, or the arrow of a project with sub-projects. -->
		{#if !flat && node.children.length > 0}
			<button
				class="hit-area relative -mx-1 inline-flex size-[17px] shrink-0 items-center justify-center rounded"
				style:color={workspace.colorOf(project.id)}
				aria-label={collapsed ? t('projects.expand') : t('projects.collapse')}
				aria-expanded={!collapsed}
				onclick={() => workspace.toggleCollapsed(project.id)}
				><ChevronRight class={['size-4 transition-transform', !collapsed && 'rotate-90']} strokeWidth={3} aria-hidden="true" /></button
			>
		{:else}
			<span class="size-[9px] shrink-0 rounded-full" style:background-color={workspace.colorOf(project.id)} aria-hidden="true"></span>
		{/if}
		<button class={['flex min-h-[42px] min-w-0 flex-1 items-center py-1 pl-3 text-left text-sm max-xl:pl-1.5', 'gap-1.5 max-xl:gap-1']} aria-current={selectedID === project.id ? 'page' : undefined} onclick={() => onselect(project.id)}>
			<span class="truncate" title={project.name} data-testid="project-name">{project.name}</span>
			{#if !mine && depth === 0}
				<!-- Crowded row (big numbers): the owner name gives way first, down to its icon (it wraps out of sight as a whole, never half a name; tooltip); then the task count (acceptance round 5). -->
				<span class={['text-muted-foreground h-4 min-w-3.5 flex-1 basis-0 flex-wrap content-start items-center justify-end gap-x-1 gap-y-2 overflow-hidden text-xs', bare ? 'hidden' : 'flex']} title={t('sidebar.sharedIcon', { name: project.ownerName ?? '' })} data-testid="shared-marker">
					<Users class="size-3.5 shrink-0" aria-hidden="true" />
					{#if project.ownerName && !crowded}<span class="max-w-20 truncate">{project.ownerName}</span>{/if}
				</span>
			{/if}
			<!-- Shared rows: the owner name already pushes it right (ml-auto); no extra margin, so name, mark and count fit in one line. -->
			<AttentionMark class={!mine && depth === 0 ? '' : 'ml-auto'} {mark} sum={chatNew > 0 || tight} testid="project-attention" />
			<NewMark class={mark.count === 0 && (mine || depth > 0) ? 'ml-auto' : ''} count={chatNew} compact={tight} testid="project-chat-new" />
		</button>
		{#if count > 0}<span class={['text-text-2 group-hover:hidden group-focus-within:hidden shrink-0 font-mono text-[0.8125rem] font-medium', crowded ? 'max-w-0 overflow-hidden' : 'ml-2']} data-testid="project-count" data-gave-way={crowded ? 'true' : undefined} title={openTasks}><span aria-hidden="true">{capCount(count, 99)}</span><span class="sr-only">{openTasks}</span></span>{/if}
		<Popover
			label={t('projects.menu', { name: project.name })}
			align="end"
			bind:open={menuOpen}
			bind:at={menuAt}
			class="text-muted-foreground hover:bg-background/70 hidden size-7 shrink-0 items-center justify-center rounded-md [@media(hover:none)]:inline-flex group-hover:inline-flex group-focus-within:inline-flex aria-expanded:inline-flex"
		>
			{#snippet trigger()}<Ellipsis class="size-4" aria-hidden="true" />{/snippet}
			{#snippet children(close)}
				<MenuItem onclick={() => { onfavorite(project); close(); }}>
					<Star class="size-4" aria-hidden="true" />{fav ? t('projects.unfavorite') : t('projects.favorite')}
				</MenuItem>
				{#if needManage}<LockNote class="max-w-64 px-2.5 py-1.5" sentence={needManage} testid="project-item-lock" />{/if}
				<MenuItem disabled={!!needManage} title={needManage} onclick={() => { open('rename'); close(); }}>{t('common.rename')}</MenuItem>
				<MenuItem disabled={!!needManage} title={needManage} onclick={() => { open('sub'); close(); }}>{t('projects.addSub')}</MenuItem>
				{#if subproject}
					<MenuItem testid="project-own-place" onclick={() => { toggleOwnPlace(); close(); }}>{project.priorityInherited ? t('priority.ownPlace') : t('priority.likeParent')}</MenuItem>
				{/if}
				<MenuItem testid="project-move-to" disabled={!!needManage} title={needManage} onclick={() => { open('move'); close(); }}>{t('projects.moveToMenu')}</MenuItem>
				<MenuItem onclick={() => { onshare(project); close(); }}>{t('project.share')}</MenuItem>
				<MenuItem danger disabled={!!needOwner} title={needOwner} onclick={() => { open('delete'); close(); }}>{t('common.delete')}</MenuItem>
			{/snippet}
		</Popover>
	</div>

	{#if mode !== 'none'}
		<div class="surface-module my-1 mr-1 flex min-w-0 flex-col gap-2 rounded-2xl p-2" style:margin-left="{Math.min(depth * 14 + 18, 30)}px">
			{#if mode === 'rename' || mode === 'sub'}
				<form
					class="flex min-w-0 flex-col gap-2"
					onsubmit={submit}
					use:focusFirst
					data-testid="project-name-form"
				>
					<Input
						class="w-full min-w-0"
						onkeydown={(e) => {
							if (e.key === 'Escape') {
								e.preventDefault();
								e.stopPropagation();
								open('none');
							}
						}}
						bind:value={text}
						aria-label={mode === 'rename' ? t('common.rename') : t('projects.subPlaceholder')}
						placeholder={mode === 'sub' ? t('projects.subPlaceholder') : ''}
					/>
					<div class="flex justify-end gap-1">
						<Button type="button" size="lg" variant="ghost" onclick={() => open('none')}>{t('common.cancel')}</Button>
						<Button type="submit" size="lg" loading={busy}>{t('common.save')}</Button>
					</div>
				</form>
			{:else if mode === 'move'}
				<label class="flex items-center gap-2 text-sm">
					{t('projects.moveTo')}
					<Select class="flex-1" disabled={busy} value={project.parentID ?? ''} onchange={(e) => moveTo(e.currentTarget.value)}>
						<option value="">{t('projects.root')}</option>
						{#each targets as target (target.project.id)}
							<option value={target.project.id}>{'  '.repeat(target.depth)}{target.project.name}</option>
						{/each}
					</Select>
				</label>
				<Button size="sm" variant="ghost" onclick={() => open('none')}>{t('common.cancel')}</Button>
			{:else if mode === 'delete'}
				<p class="text-sm">{t('projects.deleteConfirm', { name: project.name })}</p>
				<div class="flex gap-1">
					<Button size="sm" variant="destructive" loading={busy} onclick={() => waitFor(() => ondelete(project))}>{t('common.delete')}</Button>
					<Button size="sm" variant="ghost" onclick={() => open('none')}>{t('common.cancel')}</Button>
				</div>
			{/if}
		</div>
	{/if}

	{#if !flat && node.children.length > 0 && !collapsed}
		<ul>
			{#each node.children as child (child.project.id)}
				<Self node={child} {all} {selectedID} depth={depth + 1} {onselect} {onrename} {onadd} {onmove} {ondelete} {onshare} {onfavorite} {onreorder} />
			{/each}
		</ul>
	{/if}
</li>
