<script lang="ts">
	import FileText from '@lucide/svelte/icons/file-text';
	import { untrack } from 'svelte';
	import { api, type Attachment } from '#lib/api.js';
	import { formatSize, formatUploadTime, isImage } from '#lib/attachments.js';
	import { t } from '#lib/i18n/index.js';
	import { attempt, attemptLoad } from '#lib/notice.svelte.js';

	/** The files a review names (card 4667F414), in the order of the review; no other attachment of the card appears here. */
	let { taskID, ids }: { taskID: string; ids: string[] } = $props();

	let files = $state<Attachment[] | null>(null);
	let failed = $state(false);

	async function load() {
		failed = false;
		try {
			const all = await api.listAttachments(taskID);
			const byID = new Map(all.map((a) => [a.id.toLowerCase(), a]));
			files = ids.flatMap((id) => byID.get(id.toLowerCase()) ?? []);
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

<section class="flex min-w-0 flex-col gap-1.5" data-testid="review-files">
	<h3 class="text-sm font-semibold">{t('cc.review.files.title', { count: ids.length })}</h3>
	{#if failed}
		<p class="text-destructive text-xs" role="alert">{t('common.loadFailed')} <button type="button" class="underline" onclick={() => attempt(load)}>{t('common.retry')}</button></p>
	{:else if !files}
		<div class="bg-muted/60 h-24 animate-pulse rounded-md" role="status" aria-label={t('common.loading')}></div>
	{:else}
		<ul class="flex flex-col gap-2">
			{#each files as a (a.id)}
				<li class="bg-card flex min-w-0 flex-col overflow-hidden rounded-lg border" data-testid="review-file">
					{#if isImage(a.mediaType)}
						<a href={api.attachmentPreviewURL(a.id)} target="_blank" rel="noopener" aria-label={`${t('cc.review.files.open')}: ${a.filename}`}>
							<img src={api.attachmentPreviewURL(a.id)} alt={t('attachments.preview', { name: a.filename })} class="bg-muted max-h-72 w-full object-contain" />
						</a>
					{/if}
					<div class="flex min-w-0 items-center gap-2 px-2.5 py-2 text-xs">
						{#if !isImage(a.mediaType)}<FileText class="text-muted-foreground size-5 shrink-0" aria-hidden="true" />{/if}
						<p class="min-w-0 flex-1 [overflow-wrap:anywhere]"><span class="font-medium">{a.filename}</span> <span class="text-muted-foreground">· {formatSize(a.size)}{#if a.createdAt}{' · '}{t('attachments.uploadedAt', { time: formatUploadTime(a.createdAt) })}{/if}</span></p>
						<a class="text-ui-accent-ink shrink-0 font-medium underline" href={api.attachmentDownloadURL(a.id)} download={a.filename}>{t('attachments.download')}</a>
					</div>
				</li>
			{/each}
		</ul>
		{#if files.length < ids.length}<p class="text-muted-foreground text-xs">{t('cc.review.files.missing', { count: ids.length - files.length })}</p>{/if}
	{/if}
</section>
