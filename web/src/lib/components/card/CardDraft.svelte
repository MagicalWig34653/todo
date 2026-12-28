<script lang="ts">
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import { untrack } from 'svelte';
	import { can, newTaskProject, roleOf } from '#lib/access.js';
	import { api, ApiError, type BoardColumn } from '#lib/api.js';
	import { directory } from '#lib/assignees.svelte.js';
	import { candidatesFor } from '#lib/assignment.js';
	import { attachFile } from '#lib/attachFile.js';
	import { checkFile, formatSize } from '#lib/attachments.js';
	import { cardDetail } from '#lib/cardDetail.svelte.js';
	import { createDraftTask, type CardDraft } from '#lib/cardDraft.js';
	import { errorMessage, t, type MessageKey } from '#lib/i18n/index.js';
	import { notice } from '#lib/notice.svelte.js';
	import { PRIORITIES } from '#lib/planning.js';
	import { buildTree, flatten } from '#lib/projectTree.js';
	import { ui } from '#lib/ui.svelte.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import { Card } from '#lib/components/ui/card/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Segmented } from '#lib/components/ui/segmented/index.js';
	import { Select } from '#lib/components/ui/select/index.js';
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import Paperclip from '@lucide/svelte/icons/paperclip';
	import X from '@lucide/svelte/icons/x';
	import CardHeader from './CardHeader.svelte';
	import Markdown from './Markdown.svelte';
	import SideSection from './SideSection.svelte';

	/**
	 * The large card window as a draft (card A42C423B): the same layout as a stored card (main column, properties on the
	 * right), but nothing is sent before "Anlegen". Then the task, its planning, labels and files are stored and the window
	 * shows the stored card; "Abbrechen" (or Escape, the close button) drops the draft without a trace.
	 */
	let { currentProjectID }: { currentProjectID: string | null } = $props();

	const options = $derived(flatten(buildTree(workspace.projects)));
	// Preselected once per draft. Live refresh must not reset the choice.
	const initialProject = untrack(() => newTaskProject(workspace.projects, currentProjectID));
	let draft = $state<CardDraft>({ title: '', description: '', projectID: initialProject, columnID: null, priority: 0, due: '', labelIDs: [], files: [], assigneeID: '' });
	const people = $derived(candidatesFor(directory.people(draft.projectID), 'task'));
	let preview = $state(false);
	let field = $state<HTMLTextAreaElement | null>(null);
	// Read when switching to the preview: the field may have been resized by hand.
	let fieldHeight = $state(0);
	let busy = $state(false);
	let error = $state('');
	let fileProblem = $state('');
	let columns = $state<BoardColumn[]>([]);
	let fileInput = $state<HTMLInputElement | null>(null);

	// Columns of the chosen project; the first real column is preselected (a project without own columns has none).
	$effect(() => {
		const projectID = draft.projectID;
		columns = [];
		draft.columnID = null;
		// The list of people belongs to the project: a chosen person does not carry over.
		draft.assigneeID = '';
		if (!projectID) return;
		untrack(() => void directory.load(projectID, true));
		let stale = false;
		api.projectBoard(projectID).then(
			(board) => {
				if (stale) return;
				columns = board.mode === 'columns' ? board.columns.filter((c) => c.id) : [];
				draft.columnID = columns[0]?.id ?? null;
			},
			() => undefined
		);
		return () => {
			stale = true;
		};
	});

	function addFiles(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		fileProblem = '';
		for (const file of Array.from(input.files ?? [])) {
			const problem = checkFile(file);
			if (problem) fileProblem = t(`attachments.problem.${problem}` as MessageKey);
			else draft.files = [...draft.files, file];
		}
		input.value = '';
	}

	async function create(e: Event) {
		e.preventDefault();
		if (busy) return;
		if (!draft.title.trim()) {
			error = t('quickAdd.emptyTitle');
			return;
		}
		busy = true;
		error = '';
		try {
			const out = await createDraftTask(api, draft, (taskID, file) => attachFile(taskID, file));
			ui.changeTick++;
			void workspace.reloadTasks().catch(() => undefined);
			cardDetail.created(out.task.id);
			if (out.failed.length) notice.text = t('draft.partial');
		} catch (err) {
			// Nothing stored: every input stays so the user can try again.
			error = err instanceof ApiError ? errorMessage(err.reason) : t('draft.failed');
		} finally {
			busy = false;
		}
	}

	const pickLabel = (id: string, on: boolean) => (draft.labelIDs = on ? [...draft.labelIDs, id] : draft.labelIDs.filter((x) => x !== id));
</script>

<form class="flex min-h-0 min-w-0 flex-1 flex-col text-sm" data-testid="card-draft" onsubmit={create}>
	<CardHeader projectID={draft.projectID || null} />
	<div class="min-h-0 flex-1 overflow-y-auto overscroll-contain md:grid md:grid-cols-[minmax(0,1fr)_minmax(260px,300px)] md:overflow-hidden lg:grid-cols-[minmax(0,1fr)_320px]">
		<!-- Main column: title, description, attachments -->
		<div class="flex min-w-0 flex-col gap-5 px-4 py-5 md:overflow-y-auto md:overscroll-contain md:px-8 md:py-6">
			<Input
				data-autofocus
				bind:value={draft.title}
				aria-label={t('tasks.titleLabel')}
				placeholder={t('draft.titlePlaceholder')}
				autocomplete="off"
				autocapitalize="sentences"
				class="h-auto bg-transparent! px-0 py-1 !text-[1.75rem] font-normal tracking-tight shadow-none! hover:border-transparent focus-visible:ring-0 md:!text-[2.125rem]"
			/>

			<section class="flex flex-col gap-2">
				<div class="flex flex-wrap items-center justify-between gap-2">
					<h3 class="label-mono" id="draft-description-label">{t('card.description')}</h3>
					<Segmented
						label={t('card.description')}
						value={preview ? 'preview' : 'write'}
						options={[{ value: 'write', label: t('draft.write') }, { value: 'preview', label: t('draft.preview'), testid: 'draft-preview' }]}
						onchange={(view) => {
							fieldHeight = field?.offsetHeight ?? fieldHeight;
							preview = view === 'preview';
						}}
					/>
				</div>
				{#if preview}
					<!-- The same box as the field (height, corners; inset = its 1px transparent border plus padding), so that only the text changes. -->
					<div class="surface-well min-h-40 overflow-y-auto rounded-xl px-[13px] py-[9px] leading-relaxed" style:height="{fieldHeight}px" data-testid="draft-preview-field">
						{#if draft.description.trim()}<Markdown text={draft.description} />{:else}<p class="text-muted-foreground">{t('draft.previewEmpty')}</p>{/if}
					</div>
				{:else}
					<Textarea bind:ref={field} bind:value={draft.description} aria-labelledby="draft-description-label" placeholder={t('draft.descriptionPlaceholder')} class="min-h-40 text-sm leading-relaxed" />
				{/if}
			</section>

			<section class="flex flex-col gap-2" aria-label={t('card.side.attachments')}>
				<div class="flex items-center justify-between gap-2">
					<h3 class="label-mono">{t('card.side.attachments')}</h3>
					<Button type="button" variant="outline" size="sm" onclick={() => fileInput?.click()}>
						<Paperclip class="size-4" aria-hidden="true" />{t('draft.addFiles')}
					</Button>
					<Input
						{@attach (node: HTMLInputElement) => {
							fileInput = node;
						}}
						bind:value={() => '', () => {}}
						type="file"
						multiple
						class="hidden"
						tabindex={-1}
						aria-hidden="true"
						accept="image/png,image/jpeg,image/webp,application/pdf"
						data-testid="draft-files"
						onchange={addFiles}
					/>
				</div>
				{#if draft.files.length}
					<ul class="flex flex-col gap-1">
						{#each draft.files as file, i (i)}
							<li class="surface-well flex min-h-9 items-center justify-between gap-2 rounded-lg px-3" data-testid="draft-file">
								<span class="min-w-0 truncate">{file.name} <span class="text-muted-foreground">· {formatSize(file.size)}</span></span>
								<Button
									variant="ghost"
									size="icon-xs"
									class="text-muted-foreground hit-area"
									aria-label={t('draft.removeFile', { name: file.name })}
									onclick={() => (draft.files = draft.files.filter((_, j) => j !== i))}
								>
									<X class="size-4" aria-hidden="true" />
								</Button>
							</li>
						{/each}
					</ul>
				{:else}
					<p class="text-muted-foreground text-xs">{t('attachments.hint')}</p>
				{/if}
				{#if fileProblem}<p role="alert" class="text-destructive text-xs">{fileProblem}</p>{/if}
			</section>
		</div>

		<!-- Properties, as in the stored card -->
		<aside class="flex min-w-0 flex-col px-4 py-3 md:overflow-y-auto md:overscroll-contain md:py-6 md:pr-5 md:pl-1" aria-label={t('card.sidebar')}>
			<Card class="shrink-0 px-4 py-1">
			<SideSection title={t('card.side.project')}>
				<Select class="w-full" bind:value={draft.projectID} aria-label={t('card.side.project')}>
					{#each options as o (o.project.id)}<option value={o.project.id} disabled={!can(roleOf(o.project), 'addTask')}>{'  '.repeat(o.depth)}{o.project.name}</option>{/each}
				</Select>
			</SideSection>
			{#if directory.mayAssign(draft.projectID)}
				<SideSection title={t('assign.field')} testid="side-assignee">
					<Select class="w-full" bind:value={draft.assigneeID} aria-label={t('assign.field')}>
						<option value="">{t('assign.nobody')}</option>
						{#each people as p (p.userID)}<option value={p.userID}>{p.displayName}</option>{/each}
					</Select>
				</SideSection>
			{/if}
			{#if columns.length}
				<SideSection title={t('draft.column')}>
					<Select class="w-full" bind:value={draft.columnID} aria-label={t('draft.column')}>
						{#each columns as c (c.id)}<option value={c.id}>{c.name}</option>{/each}
					</Select>
				</SideSection>
			{/if}
			<SideSection title={t('planning.priority')}>
				<Select class="w-full" bind:value={draft.priority} aria-label={t('planning.priority')}>
					{#each PRIORITIES as p (p)}<option value={p}>{t(`planning.priority.${p}` as MessageKey)}</option>{/each}
				</Select>
			</SideSection>
			<SideSection title={t('draft.due')}>
				<Input type="date" bind:value={draft.due} aria-label={t('draft.due')} />
			</SideSection>
			<SideSection title={t('card.side.labels')}>
				{#if workspace.labels.length}
					<div class="flex flex-wrap gap-1.5">
						{#each workspace.labels as l (l.id)}
							<label class="has-checked:border-ui-accent has-checked:bg-ui-accent-soft has-checked:text-ui-accent-ink surface-well inline-flex border-transparent min-h-8 items-center gap-1.5 rounded-tag border px-2.5 text-xs font-medium">
								<Checkbox class="size-4" value={l.id} checked={draft.labelIDs.includes(l.id)} onchange={(e) => pickLabel(l.id, e.currentTarget.checked)} />{l.name}
							</label>
						{/each}
					</div>
				{:else}
					<p class="text-muted-foreground text-xs">{t('draft.noLabels')}</p>
				{/if}
			</SideSection>
			</Card>
		</aside>
	</div>
	<footer class="flex shrink-0 flex-wrap items-center justify-end gap-3 border-t px-4 py-4 md:px-5">
		{#if error}<p role="alert" class="text-destructive mr-auto text-sm" data-testid="draft-error">{error}</p>{/if}
		<Button type="button" variant="ghost" onclick={() => cardDetail.close()}>{t('common.cancel')}</Button>
		<Button type="submit" disabled={busy} data-testid="draft-create">{busy ? t('draft.creating') : t('draft.create')}</Button>
	</footer>
</form>
