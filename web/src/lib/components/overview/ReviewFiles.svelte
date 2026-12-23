<script lang="ts">
	import FileText from '@lucide/svelte/icons/file-text';
	import Download from '@lucide/svelte/icons/download';
	import { untrack } from 'svelte';
	import { api, type Attachment } from '#lib/api.js';
	import { dedupeFiles, formatSize, formatUploadTime, isImage, sharedUploadTime, shortNames, tileSpots } from '#lib/attachments.js';
	import { t } from '#lib/i18n/index.js';
	import { attempt, attemptLoad } from '#lib/notice.svelte.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Card } from '#lib/components/ui/card/index.js';
	import FileViewer from '../files/FileViewer.svelte';

	/** The files a review names (card 4667F414), in the order of the review; no other attachment of the card appears here. */
	let { taskID, ids }: { taskID: string; ids: string[] } = $props();

	let files = $state<Attachment[] | null>(null);
	let failed = $state(false);
	let missing = $state(0);
	let viewing = $state<Attachment | null>(null);
	/** Up to two files are shown large; more become a grid of tiles so a list of reviews stays short. */
	const tiles = $derived(ids.length > 2);
	/**
	 * In tiles only the first ones show (`tileSpots`: four places on a phone, six pictures on a computer); the rest wait
	 * behind one button so a review in a list stays a screen high. A PDF among the rest still shows (a concept is what
	 * the person usually wants to read, Abnahme Runde 3 B4). A phone is a screen under 640 px (`sm:` below), not a narrow card.
	 */
	let all = $state(false);
	/** Tiles shorten in the middle, so -r2/-r3 and the extension stay visible; the tooltip has the full name (card 6E62CE6E). */
	const short = $derived.by(() => {
		const list = files ?? [];
		const names = shortNames(list.map((a) => a.filename), 22);
		return new Map(list.map((a, i) => [a.id, names[i]]));
	});
	const spots = $derived.by(() => {
		const list = tiles ? (files ?? []) : [];
		const of = tileSpots(list);
		return new Map(list.map((a, i) => [a.id, of[i]]));
	});
	const visible = $derived((files ?? []).filter((a) => all || spots.get(a.id) !== 'folded'));
	const narrowFolds = $derived([...spots.values()].some((s) => s !== 'open'));
	const wideFolds = $derived([...spots.values()].includes('folded'));
	/** One time for all tiles stands once in the heading (card 5E6CA66C). */
	const uploaded = $derived(tiles && files ? sharedUploadTime(files) : '');

	async function load() {
		failed = false;
		try {
			const all = await api.listAttachments(taskID);
			const byID = new Map(all.map((a) => [a.id.toLowerCase(), a]));
			missing = ids.filter((id) => !byID.has(id.toLowerCase())).length;
			// Equal files (same checksum) show once (card BE8064D1); the count in the title follows what shows.
			files = dedupeFiles(ids.flatMap((id) => byID.get(id.toLowerCase()) ?? []));
		} catch (e) {
			failed = true;
			throw e;
		}
	}
	/** Primitive on purpose: a reloaded review list hands in a new array with the same content. */
	const key = $derived(`${taskID} ${ids.join(' ')}`);
	$effect(() => {
		void key;
		untrack(() => attemptLoad(load));
	});
</script>

<section class="@container flex min-w-0 flex-col gap-1.5" data-testid="review-files">
	<h3 class="text-sm font-semibold">{t('cc.review.files.title', { count: files?.length ?? ids.length })}{#if uploaded}<span class="text-muted-foreground font-normal">{` · ${t('cc.review.files.uploaded', { time: uploaded })}`}</span>{/if}</h3>
	{#if failed}
		<p class="text-destructive text-xs" role="alert">{t('common.loadFailed')} <Button variant="link" class="h-auto p-0 text-xs" onclick={() => attempt(load)}>{t('common.retry')}</Button></p>
	{:else if !files}
		<div class="bg-muted/60 h-24 animate-pulse rounded-md" role="status" aria-label={t('common.loading')}></div>
	{:else}
		<ul class={tiles ? 'grid grid-cols-2 gap-2 @md:grid-cols-3 @2xl:grid-cols-4' : 'flex flex-col gap-2'}>
			{#each visible as a (a.id)}
				<li class={['min-w-0 flex-col', !all && spots.get(a.id) === 'wide' ? 'hidden sm:flex' : 'flex']} data-testid="review-file">
					<Card class="flex h-full flex-col overflow-hidden rounded-xl p-0">
					{#if isImage(a.mediaType)}
						<Button variant="ghost" class="block h-auto w-full rounded-none p-0" tabindex={-1} aria-label={`${t('files.view')}: ${a.filename}`} onclick={() => (viewing = a)}>
							<img src={tiles ? api.attachmentThumbURL(a.id) : api.attachmentPreviewURL(a.id)} alt={t('attachments.preview', { name: a.filename })} class={['bg-muted w-full', tiles ? 'aspect-[4/3]' : 'max-h-64', 'object-contain']} loading="lazy" />
						</Button>
					{:else if tiles}
						<Button variant="ghost" class="bg-muted text-muted-foreground aspect-[4/3] h-auto w-full rounded-none" tabindex={-1} aria-label={`${t('files.view')}: ${a.filename}`} onclick={() => (viewing = a)}>
							<FileText class="size-8" aria-hidden="true" /><span class="ms-1 text-xs font-semibold">PDF</span>
						</Button>
					{/if}
					{#if tiles}
						<div class="flex min-w-0 flex-col gap-1 px-2 py-1.5 text-xs">
							<p class="font-medium [overflow-wrap:anywhere]" title={a.filename} data-testid="review-file-name">{short.get(a.id) ?? a.filename}</p>
							{#if a.createdAt && !uploaded}<p class="text-muted-foreground" data-testid="review-file-time">{t('attachments.uploadedAt', { time: formatUploadTime(a.createdAt) })}</p>{/if}
							<span class="flex flex-wrap items-center justify-between gap-2">
								<Button variant="outline" size="sm" class="hit-area" aria-label={`${t('files.view')}: ${a.filename}`} data-testid="file-open" onclick={() => (viewing = a)}>{t('files.view')}</Button>
								<Button variant="ghost" size="icon-sm" class="hit-area" href={api.attachmentDownloadURL(a.id)} download={a.filename} aria-label={`${t('attachments.download')}: ${a.filename}`} title={t('attachments.download')}><Download aria-hidden="true" /></Button>
							</span>
						</div>
					{:else}
						<div class="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 px-2.5 py-1 text-xs">
							<p class="flex min-w-0 flex-1 basis-40 items-center gap-2">
								{#if !isImage(a.mediaType)}<FileText class="text-muted-foreground size-5 shrink-0" aria-hidden="true" />{/if}
								<span class="min-w-0 [overflow-wrap:anywhere]"><span class="font-medium">{a.filename}</span> <span class="text-muted-foreground">· {formatSize(a.size)}{#if a.createdAt}{' · '}{t('attachments.uploadedAt', { time: formatUploadTime(a.createdAt) })}{/if}</span></span>
							</p>
							<span class="flex shrink-0 items-center gap-3">
								<Button variant="outline" size="sm" class="hit-area" aria-label={`${t('files.view')}: ${a.filename}`} data-testid="file-open" onclick={() => (viewing = a)}>{t('files.view')}</Button>
								<Button variant="ghost" size="sm" class="hit-area" href={api.attachmentDownloadURL(a.id)} download={a.filename}>{t('attachments.download')}</Button>
							</span>
						</div>
										{/if}
					</Card>
				</li>
			{/each}
		</ul>
		{#if narrowFolds}
			<Button variant="outline" size="sm" class={['hit-area self-start', !wideFolds && 'sm:hidden']} aria-expanded={all} data-testid="review-files-more" onclick={() => (all = !all)}>{all ? t('cc.review.files.fewer') : t('cc.review.files.all', { count: files.length })}</Button>
		{/if}
		{#if missing > 0}<p class="text-muted-foreground text-xs">{t('cc.review.files.missing', { count: missing })}</p>{/if}
	{/if}
</section>
<FileViewer bind:file={viewing} siblings={(files ?? []).filter((a) => isImage(a.mediaType))} />
