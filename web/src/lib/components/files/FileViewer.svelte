<script lang="ts">
	import X from '@lucide/svelte/icons/x';
	import Download from '@lucide/svelte/icons/download';
	import { api } from '#lib/api.js';
	import { isImage, type ViewedFile } from '#lib/attachments.js';
	import { t } from '#lib/i18n/index.js';
	import { renderPdf } from '#lib/pdfPages.js';
	import Dialog from '../app/Dialog.svelte';
	import ZoomPane from './ZoomPane.svelte';

	/**
	 * The one in-app viewer for attachments (card 4667F414): a picture large, a PDF page by page. Used at the review, under
	 * "Anhänge" and in the card chat, so every file opens the same way and nobody has to leave the app.
	 */
	let { file = $bindable(null) }: { file?: ViewedFile | null } = $props();

	let pages = $state<HTMLDivElement | null>(null);
	let phase = $state<'loading' | 'ready' | 'failed'>('loading');
	let count = $state(0);
	/** Bumped by "Erneut versuchen" to draw the PDF again. */
	let tries = $state(0);
	/** Width of the picture at 100 % (0 until it has loaded); the zoom pane fits and zooms from it (card 992DDF0D). */
	let natural = $state(0);
	let imageFailed = $state(false);

	$effect(() => {
		const f = file;
		void tries;
		natural = 0;
		imageFailed = false;
		if (!f || !isImage(f.mediaType)) return;
		const probe = new Image();
		let dead = false;
		probe.onload = () => !dead && (natural = probe.naturalWidth || 1);
		probe.onerror = () => !dead && (imageFailed = true);
		probe.src = api.attachmentPreviewURL(f.id);
		return () => {
			dead = true;
			probe.onload = probe.onerror = null;
		};
	});

	$effect(() => {
		const f = file;
		const host = pages;
		void tries;
		if (!f || !host || isImage(f.mediaType)) return;
		const stop = new AbortController();
		phase = 'loading';
		host.replaceChildren();
		renderPdf(api.attachmentDownloadURL(f.id), host, Math.min(host.clientWidth || 360, 900), stop.signal)
			.then((n) => !stop.signal.aborted && ((count = n), (phase = 'ready')))
			.catch(() => !stop.signal.aborted && (phase = 'failed'));
		return () => stop.abort();
	});
	// Escape closes only the viewer, not the card window behind it.
	$effect(() => {
		if (!file) return;
		const esc = (e: KeyboardEvent) => {
			if (e.key !== 'Escape') return;
			e.preventDefault();
			e.stopImmediatePropagation();
			file = null;
		};
		window.addEventListener('keydown', esc, true);
		return () => window.removeEventListener('keydown', esc, true);
	});
</script>

<Dialog bind:open={() => file !== null, (v) => { if (!v) file = null; }} large title={file?.filename ?? ''} testid="file-viewer">
	{#if file}
		<header class="flex items-center gap-2 border-b px-3 py-2 pt-[max(0.5rem,env(safe-area-inset-top))] md:px-5">
			<h2 class="min-w-0 flex-1 truncate text-sm font-semibold" title={file.filename}>{file.filename}</h2>
			<a class="text-ui-accent-ink hover:bg-muted inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium" href={api.attachmentDownloadURL(file.id)} download={file.filename} data-testid="file-viewer-download">
				<Download class="size-4" aria-hidden="true" />{t('attachments.download')}
			</a>
			<button type="button" class="text-muted-foreground hover:bg-muted inline-flex size-9 items-center justify-center rounded-lg" aria-label={t('common.close')} data-testid="file-viewer-close" onclick={() => (file = null)}>
				<X class="size-5" aria-hidden="true" />
			</button>
		</header>
		{#if isImage(file.mediaType)}
			{#if imageFailed}
				<div class="bg-muted/50 min-h-0 flex-1 p-4"><p class="text-sm" role="alert" data-testid="file-viewer-failed">{t('files.viewer.failed')} <button type="button" class="text-ui-accent-ink font-medium underline" onclick={() => tries++}>{t('common.retry')}</button></p></div>
			{:else}
				<ZoomPane naturalWidth={natural} label={file.filename} onclose={() => (file = null)}>
					{#snippet children()}
						<img src={api.attachmentPreviewURL(file!.id)} alt={t('attachments.preview', { name: file!.filename })} draggable="false" class="block h-auto w-full max-w-none select-none" data-testid="file-viewer-image" />
					{/snippet}
				</ZoomPane>
				{#if natural === 0}<div class="bg-muted absolute inset-x-0 top-14 h-64 animate-pulse" role="status" aria-label={t('common.loading')}></div>{/if}
			{/if}
		{:else}
		<div class="bg-muted/50 min-h-0 flex-1 overflow-y-auto p-3 md:p-5">
			{#if phase === 'loading'}<div class="bg-muted h-64 animate-pulse rounded-md" role="status" aria-label={t('common.loading')}></div>{/if}
			{#if phase === 'failed'}
				<p class="text-sm" role="alert" data-testid="file-viewer-failed">{t('files.viewer.failed')} <button type="button" class="text-ui-accent-ink font-medium underline" onclick={() => tries++}>{t('common.retry')}</button></p>
			{/if}
			<div bind:this={pages} class="mx-auto flex max-w-[900px] flex-col gap-3" data-testid="pdf-pages" data-pages={count}></div>
		</div>
		{/if}
	{/if}
</Dialog>
