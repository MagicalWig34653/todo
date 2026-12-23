<script lang="ts">
	import { t } from '#lib/i18n/index.js';
	import BuildStatusBadge from '#lib/components/BuildStatusBadge.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import Maximize from '@lucide/svelte/icons/maximize';
	import type { ViewedFile } from '#lib/attachments.js';
	import FileViewer from '../files/FileViewer.svelte';

	/** Large view of screenshots and images with previous/next, thumbnails and the zooming viewer (FileViewer, card 992DDF0D). */
	export interface GalleryImage {
		id: string;
		url: string;
		thumb?: string;
		label: string;
		status?: string;
		commit?: string;
	}
	let { images }: { images: GalleryImage[] } = $props();

	let index = $state(0);
	let viewing = $state<ViewedFile | null>(null);
	const current = $derived(images[Math.min(index, images.length - 1)]);
	const many = $derived(images.length > 1);

	function step(delta: number) {
		if (images.length === 0) return;
		index = (Math.min(index, images.length - 1) + delta + images.length) % images.length;
	}
	function onkeydown(e: KeyboardEvent) {
		if (!many || (e.target as HTMLElement).closest('input,textarea,select')) return;
		if (e.key === 'ArrowLeft') (e.preventDefault(), step(-1));
		else if (e.key === 'ArrowRight') (e.preventDefault(), step(1));
	}
	function enlarge() {
		if (current) viewing = { id: current.id, filename: current.label, mediaType: 'image/png' };
	}
</script>

{#if current}
	<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
	<div class="flex min-w-0 flex-col gap-2" role="group" aria-label={t('card.gallery')} data-testid="card-gallery" {onkeydown}>
		<div class="surface-well relative flex min-h-48 items-center justify-center overflow-hidden rounded-xl">
			<Button variant="ghost" class="block h-auto max-w-full shrink p-0" aria-label={t('cc.detail.buildOpen')} data-testid="gallery-image-open" onclick={enlarge}>
				<img src={current.url} alt={current.label} class="max-h-[60vh] w-auto max-w-full object-contain" data-testid="gallery-image" />
			</Button>
			{#if many}
				<Button variant="secondary" size="icon" class="absolute top-1/2 left-2 -translate-y-1/2 rounded-full opacity-90" aria-label={t('card.gallery.prev')} data-testid="gallery-prev" onclick={() => step(-1)}>
					<ChevronLeft aria-hidden="true" />
				</Button>
				<Button variant="secondary" size="icon" class="absolute top-1/2 right-2 -translate-y-1/2 rounded-full opacity-90" aria-label={t('card.gallery.next')} data-testid="gallery-next" onclick={() => step(1)}>
					<ChevronRight aria-hidden="true" />
				</Button>
			{/if}
		</div>
		<div class="flex flex-wrap items-center justify-between gap-2 text-xs">
			<span class="text-muted-foreground min-w-0 [overflow-wrap:anywhere]" aria-live="polite">
				{current.label}{many ? ` · ${t('card.gallery.count', { index: Math.min(index, images.length - 1) + 1, total: images.length })}` : ''}
				<BuildStatusBadge status={current.status} commit={current.commit} />
			</span>
			<Button variant="outline" size="sm" onclick={enlarge} data-testid="gallery-enlarge"><Maximize aria-hidden="true" />{t('card.gallery.enlarge')}</Button>
		</div>
		{#if many}
			<div class="flex gap-2 overflow-x-auto pb-1">
				{#each images as image, i (image.id)}
					<Button
						variant="ghost"
						class={['surface-well size-16 overflow-hidden rounded-lg p-0', i === index && 'ring-ui-accent ring-2'].filter(Boolean).join(' ')}
						aria-label={t('card.gallery.show', { label: image.label })}
						aria-current={i === index}
						onclick={() => (index = i)}
					>
						<img src={image.thumb ?? image.url} alt="" loading="lazy" class="size-full object-cover object-top" />
					</Button>
				{/each}
			</div>
		{/if}
	</div>
{/if}
<FileViewer bind:file={viewing} siblings={images.map((i) => ({ id: i.id, filename: i.label, mediaType: 'image/png' }))} />
