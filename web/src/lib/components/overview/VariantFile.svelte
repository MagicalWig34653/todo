<script lang="ts">
	import FileText from '@lucide/svelte/icons/file-text';
	import ImageOff from '@lucide/svelte/icons/image-off';
	import { api, type Attachment } from '#lib/api.js';
	import { isImage } from '#lib/attachments.js';
	import { t } from '#lib/i18n/index.js';
	import { pdfPageCount } from '#lib/pdfPages.js';
	import { attachmentsOf } from '#lib/taskAttachments.js';
	import { variantName } from '#lib/reviewVariants.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import FileViewer from '../files/FileViewer.svelte';

	/**
	 * The file of one review variant (card BE8064D1): a picture opens large with a tap, a PDF shows as a tile with its file name and
	 * page count and a tap opens it in a NEW TAB (Lino 15.12., browser PDF view of the same-origin preview route). Whatever the file is, there is always a way in:
	 * a file that cannot be shown inline gets a plain download link, never only "Vorschau nicht verfügbar".
	 */
	let {
		taskID,
		attachmentID,
		variantID,
		label,
		prefix
	}: { taskID: string; attachmentID: string; variantID: string; label: string; prefix: 'review-variant' | 'review-chosen' } = $props();

	let file = $state<Attachment | null | undefined>(undefined); // undefined = still loading, null = not found
	let imageFailed = $state(false);
	let pages = $state<number | null>(null);
	let viewing = $state<Attachment | null>(null);

	$effect(() => {
		const id = attachmentID.toLowerCase();
		const task = taskID;
		let dead = false;
		file = undefined;
		pages = null;
		imageFailed = false;
		attachmentsOf(task)
			.then((all) => {
				if (dead) return;
				file = all.find((a) => a.id.toLowerCase() === id) ?? null;
				if (file && !isImage(file.mediaType)) {
					pdfPageCount(api.attachmentDownloadURL(file.id)).then((n) => !dead && (pages = n)).catch(() => {});
				}
			})
			.catch(() => !dead && (file = null));
		return () => (dead = true);
	});

	const pagesText = $derived(pages === null ? '' : pages === 1 ? t('files.pages.one') : t('files.pages.many', { count: pages }));
	const name = $derived(variantName(variantID));
	const open = (a: Attachment) => (viewing = a);
</script>

{#snippet fallback()}
	<div class="bg-muted text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border px-2.5 py-1.5 text-xs" data-testid="{prefix === 'review-variant' ? 'review-variant-placeholder' : 'review-chosen-fallback'}">
		<ImageOff class="size-4 shrink-0" aria-hidden="true" />
		<span class="min-w-0 break-words"><span class="font-medium">{label}</span> · {t('cc.review.variants.noPreview')}</span>
		<Button variant="outline" size="sm" class="hit-area" href={api.attachmentDownloadURL(attachmentID)} download data-testid="{prefix}-download">{t('cc.review.variants.openFile')}</Button>
	</div>
{/snippet}

{#if file === undefined}
	<div class="bg-muted/60 aspect-video w-full animate-pulse rounded-lg border" role="status" aria-label={t('common.loading')}></div>
{:else if file === null || (file && isImage(file.mediaType) && imageFailed)}
	{@render fallback()}
{:else if isImage(file.mediaType)}
	<Button variant="ghost" class="block h-auto w-full rounded-lg p-0" aria-label={`${t('files.view')}: ${file.filename}`} data-testid="{prefix}-open" onclick={() => open(file as Attachment)}>
		<img
			src={api.attachmentPreviewURL(file.id)}
			alt={t('cc.review.variants.imageAlt', { name, label })}
			loading="lazy"
			class="bg-muted aspect-video w-full rounded-lg border object-cover"
			data-testid="{prefix}-image"
			onerror={() => (imageFailed = true)}
		/>
	</Button>
{:else}
		<Button
		variant="outline"
		href={api.attachmentViewURL(file.id)}
		target="_blank"
		rel="noopener"
		class="h-auto w-full justify-start gap-3 p-3 text-start font-normal whitespace-normal"
		aria-label={`${t('files.view')}: ${file.filename}${pagesText ? `, ${pagesText}` : ''}`}
		data-testid="{prefix}-open"
	>
		<span class="bg-background text-ui-accent-ink flex size-11 shrink-0 items-center justify-center rounded-md border"><FileText class="size-6" aria-hidden="true" /></span>
		<span class="flex min-w-0 flex-col">
			<span class="text-sm font-medium [overflow-wrap:anywhere]" data-testid="{prefix}-file">{file.filename}</span>
			<span class="text-muted-foreground text-xs"><span data-testid="{prefix}-pages">{pagesText}</span>{pagesText ? ' · ' : ''}<span class="text-ui-accent-ink font-semibold">{t('cc.review.variants.openPdf')}</span></span>
				</span>
	</Button>
{/if}
<FileViewer bind:file={viewing} />
