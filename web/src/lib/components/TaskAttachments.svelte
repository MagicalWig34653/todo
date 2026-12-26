<script lang="ts">
	import LoadFailed from './app/LoadFailed.svelte';
	import { Card } from '#lib/components/ui/card/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import Lock from '@lucide/svelte/icons/lock';
	import { untrack } from 'svelte';
	import { Select } from '#lib/components/ui/select/index.js';
	import { api, type Attachment, type AttachmentRole } from '#lib/api.js';
	import { ATTACHMENT_ROLES, checkFile, dedupeFiles, formatSize, formatUploadTime, isImage, sha256Hex, shortNames, splitSuperseded } from '#lib/attachments.js';
	import { t, type MessageKey } from '#lib/i18n/index.js';
	import { instant } from '#lib/instant.svelte.js';
	import { attempt, attemptLoad } from '#lib/notice.svelte.js';
	import { onMount } from 'svelte';
	import { sameList, startLiveRefresh } from '#lib/liveRefresh.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import FileText from '@lucide/svelte/icons/file-text';
	import FileViewer from './files/FileViewer.svelte';
	import FoldToggle from './files/FoldToggle.svelte';
	import { firstOf, nearEnd } from '#lib/longList.js';
	import { rememberView, seenView, viewStamp } from '#lib/viewCache.js';

	/** A card may carry hundreds of files; only the first tiles are drawn, more follow as the end comes near (card 2ECC9F8C). */
	const TILES = 24;

	/** `readOnlyReason`: without edit rights the list stays, the upload is replaced by this reason. */
	/**
	 * `listed`: the files the surrounding card has already read. With them the section does not read on its own (card
	 * 0192C7E4: every read of a card once); the card's next answer replaces them.
	 * `folded`: attachment IDs shown elsewhere (by the pending review and its variants). With them the other files start folded
	 * away under "Ältere Anhänge (n)". Equal files (same checksum) show once, and a copy of a named file counts as that file.
	 */
	let { taskID, listed, onchanged, readOnlyReason, folded = [] }: { taskID: string; listed?: Attachment[] | null; onchanged?: () => unknown; readOnlyReason?: string; folded?: string[] } = $props();

	let items = $state<Attachment[]>([]);
	const folding = $derived(folded.length > 0);
	const shown = $derived.by(() => {
		const hide = new Set(folded.map((id) => id.toLowerCase()));
		const hideSums = new Set(items.filter((a) => hide.has(a.id.toLowerCase())).map((a) => a.checksum));
		// By name (numbers in order): the server lists by ID, which reads as random with many files.
		const sorted = items.filter((a) => !hide.has(a.id.toLowerCase()) && !hideSums.has(a.checksum)).sort((a, b) => a.filename.localeCompare(b.filename, 'de', { numeric: true }));
		return dedupeFiles(sorted);
	});
	let open = $state(false);
	let viewing = $state<Attachment | null>(null);
	let role = $state<AttachmentRole>('reference');
	let busy = $state(false);
	let loaded = $state(false);
	let loadFailed = $state(false);
	let problem = $state<string | null>(null);
	let input = $state<HTMLInputElement | null>(null);
	/** IDs whose full name was tapped open. */
	let expanded = $state(new Set<string>());
	const groups = $derived(splitSuperseded(shown));
	let limit = $state(TILES);
	const more = () => (limit += TILES);
	/** Shortened per list, so two names that would look alike stay in full (card 6E62CE6E). */
	const names = $derived.by(() => {
		const short = shortNames(items.map((a) => a.filename), 22);
		return new Map(items.map((a, i) => [a.id, short[i]]));
	});

	async function setSuperseded(a: Attachment, superseded: boolean) {
		const ok = await attempt(async () => {
			const updated = await api.setAttachmentSuperseded(a.id, superseded);
			items = items.map((x) => (x.id === updated.id ? updated : x));
		});
		if (ok && onchanged) instant.refresh([onchanged]);
	}

	/** The list as last seen is on screen at once; the fresh answer replaces it only when it differs. */
	const viewKey = () => `attachments:${taskID}`;
	async function load() {
		const stamp = viewStamp();
		try {
			const next = await api.listAttachments(taskID);
			rememberView(viewKey(), next, stamp);
			if (!sameList(items, next)) items = next;
			loadFailed = false;
		} catch (e) {
			loadFailed = true;
			throw e;
		} finally {
			loaded = true;
		}
	}
	/** Primitive on purpose: `taskID={task.id}` reads `task`, so a reloaded task list would rerun the effect (a needless refetch). */
	const taskKey = $derived(taskID);
	$effect(() => {
		void taskKey;
		untrack(() => {
			limit = TILES;
			if (listed) return;
			const seen = seenView<Attachment[]>(viewKey());
			items = seen ?? [];
			loaded = seen !== undefined;
			attemptLoad(load);
		});
	});
	$effect(() => {
		const next = listed;
		if (!next) return;
		untrack(() => {
			if (!sameList(items, next)) items = next;
			loaded = true;
			loadFailed = false;
		});
	});
	onMount(() =>
		startLiveRefresh(async () => {
			if (listed) return;
			const before = items;
			const next = await api.listAttachments(taskID);
			if (items === before && !sameList(items, next)) items = next;
		}, { guardEditing: true })
	);

	async function upload(e: Event) {
		e.preventDefault();
		const file = input?.files?.[0];
		problem = null;
		if (!file) {
			// Pressing "Hochladen" without a file used to do nothing; open the picker instead (the file is sent once chosen).
			input?.click();
			return;
		}
		const p = checkFile(file);
		if (p) {
			problem = t(`attachments.problem.${p}` as MessageKey);
			return;
		}
		busy = true;
		const ok = await attempt(async () => {
			const checksum = await sha256Hex(file);
			const cap = await api.beginAttachment({
				taskID,
				filename: file.name,
				role,
				mediaType: file.type,
				size: file.size,
				checksum
			});
			try {
				await api.uploadAttachment(cap, file);
				await api.completeAttachment(cap.attachmentID);
			} catch (err) {
				// Best effort: drop the pending upload so it does not linger until expiry.
				await api.abortAttachment(cap.attachmentID).catch(() => {});
				throw err;
			}
			await load();
			open = true;
		});
		busy = false;
		if (ok && input) input.value = '';
		if (ok && onchanged) instant.refresh([onchanged]);
	}
</script>

<div class="flex flex-col gap-2">
	{#if !loaded}
		<div class="surface-well h-24 animate-pulse rounded-xl" role="status" aria-label={t('common.loading')} data-testid="attachments-loading"></div>
	{:else if loadFailed && items.length === 0}
		<LoadFailed text={t('common.loadFailed')} onretry={() => attempt(load)} testid="attachments-error" />
	{:else if items.length === 0}<p class="text-muted-foreground text-xs">{t('attachments.empty')}</p>{/if}
	{#snippet tile(a: Attachment)}
		{@const full = expanded.has(a.id) || names.get(a.id) === a.filename}
		<li class={['w-40', a.supersededAt && 'opacity-60 grayscale']} data-testid="attachment" data-superseded={a.supersededAt ? 'true' : undefined}>
			<Card class="flex h-full flex-col rounded-xl p-1.5 text-xs">
			<Button variant="ghost" class="block h-auto w-full p-0" tabindex={-1} aria-label={`${t('files.view')}: ${a.filename}`} onclick={() => (viewing = a)}>
				{#if isImage(a.mediaType)}
					<img src={api.attachmentThumbURL(a.id)} alt={t('attachments.preview', { name: a.filename })} class="h-24 w-full rounded-lg object-cover" loading="lazy" />
				{:else}
					<span class="surface-well text-muted-foreground flex h-24 items-center justify-center gap-1 rounded-lg"><FileText class="size-6" aria-hidden="true" /><span class="font-semibold">PDF</span></span>
				{/if}
			</Button>
			<!-- Shortened in the middle so -r2/-r3 and the extension stay visible; tapping shows the full name (card 6E62CE6E). -->
			{#if full}
				<p class="mt-1 [overflow-wrap:anywhere]" data-testid="attachment-name">{a.filename}</p>
			{:else}
				<Button
					variant="ghost"
					size="xs"
					class="mt-1 block h-auto min-h-8 w-full shrink px-1 text-left font-medium whitespace-normal [overflow-wrap:anywhere]"
					title={a.filename}
					aria-label={t('attachments.showFullName', { name: a.filename })}
					data-testid="attachment-name"
					onclick={() => (expanded = new Set(expanded).add(a.id))}>{names.get(a.id)}</Button
				>
			{/if}
			<p class="text-muted-foreground">{t(`attachments.role.${a.role}` as MessageKey)} · {formatSize(a.size)}</p>
			{#if a.createdAt}<p class="text-muted-foreground" data-testid="attachment-time">{t('attachments.uploadedAt', { time: formatUploadTime(a.createdAt) })}</p>{/if}
			<span class="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-1">
				<Button variant="link" size="xs" class="text-foreground h-auto p-0 font-semibold underline" aria-label={`${t('files.view')}: ${a.filename}`} data-testid="file-open" onclick={() => (viewing = a)}>{t('files.view')}</Button>
				<Button variant="link" size="xs" class="text-foreground h-auto p-0 font-medium underline" href={api.attachmentDownloadURL(a.id)} download={a.filename}>{t('attachments.download')}</Button>
				{#if !readOnlyReason}
					<Button variant="link" size="xs" class="text-muted-foreground h-auto p-0 font-medium whitespace-normal underline" data-testid="attachment-supersede" onclick={() => setSuperseded(a, !a.supersededAt)}
						>{a.supersededAt ? t('attachments.markValid') : t('attachments.markSuperseded')}</Button
					>
				{/if}
			</span>
			</Card>
		</li>
	{/snippet}
	{#snippet list()}
	<ul class="flex flex-wrap gap-2" data-testid="attachments-list">
		{#each firstOf(groups.current, limit) as a (a.id)}{@render tile(a)}{/each}
	</ul>
	{#if groups.current.length > limit}
		<div {@attach nearEnd(more)}>
			<Button variant="outline" size="sm" data-testid="attachments-more" onclick={more}>{t('common.more')}</Button>
		</div>
	{/if}
	{#if groups.superseded.length > 0}
		<details class="surface-well rounded-xl" data-testid="attachments-superseded">
			<summary class="text-muted-foreground cursor-pointer px-2 py-1.5 text-xs font-medium">{t('attachments.supersededGroup', { count: groups.superseded.length })}</summary>
			<ul class="flex flex-wrap gap-2 px-2 pb-2">
				{#each groups.superseded as a (a.id)}{@render tile(a)}{/each}
			</ul>
		</details>
	{/if}
{/snippet}
	{#if !folding}
		{@render list()}
	{:else if shown.length > 0}
		<FoldToggle bind:open label={t('cc.review.files.others', { count: shown.length })} testid="attachments-fold" />
		{#if open}{@render list()}{/if}
	{/if}
	<!-- The native file field stays hidden (it would speak the browser's language); the button opens it and the
	     chosen file uploads at once, so there is never an active "Hochladen" without a file. -->
	{#if readOnlyReason}
		<p class="text-muted-foreground flex items-start gap-2 text-xs" data-testid="attachments-readonly"><Lock class="mt-px size-3.5 shrink-0" aria-hidden="true" />{readOnlyReason}</p>
	{:else}
	<form class="flex flex-wrap items-center gap-2" onsubmit={upload}>
		<Input
			{@attach (node: HTMLInputElement) => {
				input = node;
			}}
			bind:value={() => '', () => {}}
			type="file"
			accept="image/png,image/jpeg,image/webp,application/pdf"
			aria-label={t('attachments.choose')}
			class="hidden"
			data-testid="attachment-file"
			onchange={upload}
		/>
		<label class="text-muted-foreground flex items-center gap-1.5 text-xs">
			{t('attachments.role')}
			<Select bind:value={role} data-testid="attachment-role">
				{#each ATTACHMENT_ROLES as r (r)}<option value={r}>{t(`attachments.role.${r}` as MessageKey)}</option>{/each}
			</Select>
		</label>
		<Button type="submit" size="sm" variant="outline" disabled={busy} data-testid="attachment-upload">{busy ? t('attachments.uploading') : t('attachments.upload')}</Button>
	</form>
	<p class="text-muted-foreground text-xs" data-testid="attachment-role-hint">{t(`attachments.roleHint.${role}` as MessageKey)}</p>
	<p class="text-muted-foreground text-xs">{t('attachments.hint')}</p>
	{/if}
	{#if problem}<p role="alert" class="text-destructive text-xs">{problem}</p>{/if}
</div>
<FileViewer bind:file={viewing} siblings={shown.filter((a) => isImage(a.mediaType))} />
