<script lang="ts">
	import { onDestroy } from 'svelte';
	import { ApiError, api } from '#lib/api.js';
	import { auth } from '#lib/auth.svelte.js';
	import { MAX_ZOOM, renderCrop, type Crop } from '#lib/avatarCrop.js';
	import { avatars } from '#lib/avatars.svelte.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { ImageCrop } from '#lib/components/ui/image-crop/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { t, type MessageKey } from '#lib/i18n/index.js';
	import { attempt } from '#lib/notice.svelte.js';
	import Avatar from '../app/Avatar.svelte';
	import Panel from '../app/Panel.svelte';

	/** Settings → Profile: change, crop, save and remove the own picture (card B03E21B4). */
	const TYPES = ['image/jpeg', 'image/png', 'image/webp'];

	let fileInput = $state<HTMLInputElement | null>(null);
	let source = $state<string | null>(null);
	let image = $state<HTMLImageElement>();
	let crop = $state<Crop>({ zoom: 1, x: 0, y: 0 });
	let busy = $state(false);
	let problem = $state<MessageKey | null>(null);

	const name = $derived(auth.user?.displayName ?? '?');
	const hasPicture = $derived(!!avatars.url(auth.user?.id));

	function close() {
		if (source) URL.revokeObjectURL(source);
		source = null;
	}
	onDestroy(close);

	function choose(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		input.value = '';
		if (!file) return;
		close();
		problem = null;
		if (!TYPES.includes(file.type)) {
			problem = 'settings.picture.unreadable';
			return;
		}
		crop = { zoom: 1, x: 0, y: 0 };
		source = URL.createObjectURL(file);
	}

	function unreadable() {
		close();
		problem = 'settings.picture.unreadable';
	}

	async function change(action: () => Promise<unknown>) {
		if (busy) return;
		busy = true;
		problem = null;
		await attempt(async () => {
			try {
				await action();
			} catch (e) {
				if (e instanceof ApiError && e.reason === 'invalid_image') {
					problem = 'settings.picture.unreadable';
					return;
				}
				throw e;
			}
			close();
			await avatars.load();
		});
		busy = false;
	}

	const save = () => change(async () => api.setAvatar(renderCrop(image!, crop)));
	const remove = () => change(() => api.removeAvatar());
</script>

<Panel>
	<div class="flex flex-wrap items-center gap-4">
		<span role="img" aria-label={hasPicture ? t('settings.picture.current') : t('settings.picture.initials')} data-testid="profile-picture">
			<Avatar {name} userID={auth.user?.id} size="lg" class="ring-0" />
		</span>
		<div class="flex min-w-0 flex-col gap-2">
			<b class="text-sm [overflow-wrap:anywhere]">{name}</b>
			<div class="flex flex-wrap gap-2">
				<Button variant="secondary" class="min-h-11 sm:min-h-9" disabled={busy} onclick={() => fileInput?.click()} data-testid="picture-change">{t('settings.picture.change')}</Button>
				{#if hasPicture}
					<Button variant="secondary" class="min-h-11 sm:min-h-9" disabled={busy} onclick={remove} data-testid="picture-remove">{t('settings.picture.remove')}</Button>
				{/if}
			</div>
		</div>
	</div>
	<Input {@attach (node: HTMLInputElement) => { fileInput = node; }} bind:value={() => '', () => {}} type="file" class="hidden" tabindex={-1} aria-hidden="true" accept={TYPES.join(',')} data-testid="picture-file" onchange={choose} />
	{#if problem}<p role="alert" class="text-destructive text-sm">{t(problem)}</p>{/if}
	<p class="text-muted-foreground text-xs">{t('settings.picture.audience')}</p>
</Panel>

{#if source}
	<!-- On a phone the buttons would otherwise open below the bottom bar. Only once the picture has loaded: a
	     broken file must not scroll away from its error message. -->
	<div class="scroll-mt-4 scroll-mb-40 sm:scroll-mb-4" onloadcapture={(e) => e.currentTarget.scrollIntoView({ block: 'nearest' })}>
	<Panel title={t('settings.picture.crop')}>
		<div class="flex flex-wrap items-center gap-4">
			<ImageCrop src={source} bind:crop bind:image label={t('settings.picture.cropArea')} onerror={unreadable} />
			<div class="flex min-w-36 flex-1 flex-col gap-2">
				<label class="flex flex-col gap-1 text-sm font-medium">
					{t('settings.picture.size')}
					<Input type="range" min="1" max={MAX_ZOOM} step="0.01" bind:value={crop.zoom} class="accent-primary h-11 border-0 bg-transparent px-0 shadow-none" data-testid="picture-size" />
				</label>
				<p class="text-muted-foreground text-xs">{t('settings.picture.cropHint')}</p>
				<div class="mt-2 flex flex-wrap gap-2">
					<Button class="min-h-11 sm:min-h-9" loading={busy} onclick={save} data-testid="picture-save">{t('common.save')}</Button>
					<Button variant="secondary" class="min-h-11 sm:min-h-9" disabled={busy} onclick={close} data-testid="picture-cancel">{t('common.cancel')}</Button>
				</div>
			</div>
		</div>
	</Panel>
	</div>
{/if}
