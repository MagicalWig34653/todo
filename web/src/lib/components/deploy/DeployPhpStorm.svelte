<script lang="ts">
	import { api } from '#lib/api.js';
	import { t } from '#lib/i18n/index.js';
	import { deployErrorText, phpStormAdded, type DeployPhpStormResult, type DeployTarget } from '#lib/deploy.js';
	import { Button, buttonVariants } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import { Select } from '#lib/components/ui/select/index.js';
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import FileCode from '@lucide/svelte/icons/file-code';

	/**
	 * "Aus PhpStorm übernehmen" (card 2A06456E): reads `.idea/deployment.xml` (file, pasted text or the repository) through the
	 * server's preview and shows what would change before anything goes into the form. Saving the form stays the person's step.
	 */
	let {
		target,
		basePath,
		onapply,
		onclose
	}: { target: DeployTarget; basePath: string; onapply: (result: DeployPhpStormResult, takeBasePath: boolean) => void; onclose: () => void } = $props();

	const SHOWN = 20;
	let text = $state('');
	let request = $state<{ xml: string } | { fromRepository: true } | null>(null);
	let result = $state<DeployPhpStormResult | null>(null);
	let error = $state('');
	let busy = $state(false);
	let takeBase = $state(false);
	const added = $derived(result ? phpStormAdded(target, result) : []);
	const fid = (name: string) => `deploy-ps-${name}`;
	const heading = 'label-mono';

	async function preview(next: { xml: string } | { fromRepository: true }, server?: string) {
		if (busy) return;
		busy = true;
		error = '';
		try {
			const r = await api.importPhpStorm(target.id, server ? { ...next, server } : next);
			if (!r.ok) {
				error = deployErrorText(r.code ?? 'deploy_failed');
				return;
			}
			request = next;
			if (r.server !== result?.server || !result) takeBase = !basePath.trim();
			result = r;
		} catch (e) {
			error = deployErrorText(e);
		} finally {
			busy = false;
		}
	}
	async function readFile(e: Event) {
		const file = (e.currentTarget as HTMLInputElement).files?.[0];
		if (!file) return;
		text = await file.text();
		await preview({ xml: text });
	}
	const mappingText = (m: { local: string; remote: string }) => `${m.local || t('deploy.phpstorm.root')} → ${m.remote || t('deploy.phpstorm.base')}`;
</script>

<section class="surface-well flex min-w-0 flex-col gap-3 rounded-2xl p-3" data-testid="deploy-phpstorm" aria-labelledby={fid('title')}>
	<h4 class="flex items-center gap-2 text-sm font-semibold" id={fid('title')}><FileCode class="size-4 shrink-0" aria-hidden="true" />{t('deploy.phpstorm.title')}</h4>
	<p class="text-muted-foreground text-xs">{t('deploy.phpstorm.intro')}</p>
	<div class="flex flex-wrap items-center gap-2">
		<Button type="button" size="sm" variant="outline" class="max-sm:w-full aria-disabled:opacity-60" aria-disabled={busy} data-testid="deploy-phpstorm-repository" onclick={() => void preview({ fromRepository: true })}>{t('deploy.phpstorm.repository')}</Button>
		<label class="{buttonVariants({ variant: 'outline', size: 'sm' })} focus-within:ring-ring cursor-pointer focus-within:ring-2 max-sm:w-full">
			{t('deploy.phpstorm.file')}
			<Input type="file" accept=".xml,application/xml,text/xml" class="sr-only h-px! w-px!" onchange={(e: Event) => void readFile(e)} />
		</label>
	</div>
	<div class="flex min-w-0 flex-col gap-1">
		<label class="text-sm font-medium" for={fid('xml')}>{t('deploy.phpstorm.paste')}</label>
		<Textarea id={fid('xml')} class="font-mono text-xs" rows={3} spellcheck={false} bind:value={text} />
		<div>
			<Button type="button" size="sm" variant="outline" class="max-sm:w-full aria-disabled:opacity-60" aria-disabled={busy || !text.trim()} data-testid="deploy-phpstorm-preview" onclick={() => text.trim() && void preview({ xml: text })}>{busy ? t('deploy.phpstorm.reading') : t('deploy.phpstorm.preview')}</Button>
		</div>
	</div>
	<p role="alert" class="text-destructive text-sm font-medium [overflow-wrap:anywhere] empty:hidden" data-testid="deploy-phpstorm-error">{error}</p>

	{#if result && request}
		{@const current = request}
		<div class="flex min-w-0 flex-col gap-3 border-t pt-3" aria-live="polite">
			{#if result.source}
				<p class="text-muted-foreground text-xs [overflow-wrap:anywhere]" data-testid="deploy-phpstorm-source">{t('deploy.phpstorm.source', { repository: result.source.repository, ref: result.source.ref, commit: result.source.commit.slice(0, 7) })}</p>
			{/if}
			<div class="flex min-w-0 flex-col gap-1">
				<label class="text-sm font-medium" for={fid('server')}>{t('deploy.phpstorm.server')}</label>
				<Select id={fid('server')} value={result.server} onchange={(e) => void preview(current, (e.currentTarget as HTMLSelectElement).value)}>
					{#each result.servers ?? [] as name (name)}<option value={name}>{name}</option>{/each}
				</Select>
			</div>
			<div class="grid min-w-0 gap-3 sm:grid-cols-2">
				<div class="flex min-w-0 flex-col gap-1">
					<span class={heading}>{t('deploy.phpstorm.added')}</span>
					{#if added.length}
						<ul class="font-mono text-xs">
							{#each added as x (x)}<li class="[overflow-wrap:anywhere]" data-testid="deploy-phpstorm-added">{x}</li>{/each}
						</ul>
					{:else}
						<p class="text-muted-foreground text-xs" data-testid="deploy-phpstorm-none">{t('deploy.phpstorm.none')}</p>
					{/if}
				</div>
				<div class="flex min-w-0 flex-col gap-1">
					<span class={heading}>{t('deploy.phpstorm.mappings')}</span>
					<ul class="font-mono text-xs">
						{#each result.rules?.mappings?.length ? result.rules.mappings : [{ local: '', remote: '' }] as m (m.local)}<li class="[overflow-wrap:anywhere]" data-testid="deploy-phpstorm-mapping">{mappingText(m)}</li>{/each}
					</ul>
				</div>
			</div>
			{#if result.skipped?.length}
				<p class="text-muted-foreground text-xs [overflow-wrap:anywhere]" data-testid="deploy-phpstorm-skipped">{t('deploy.phpstorm.skipped', { paths: result.skipped.join(', ') })}</p>
			{/if}
			{#if result.newlyExcluded}
				<div class="flex min-w-0 flex-col gap-1" data-testid="deploy-phpstorm-newly">
					{#if result.newlyExcluded.count}
						<p class="text-sm font-medium">{t('deploy.phpstorm.newly', { count: result.newlyExcluded.count })}</p>
						<ul class="text-muted-foreground font-mono text-xs">
							{#each result.newlyExcluded.paths.slice(0, SHOWN) as path (path)}<li class="[overflow-wrap:anywhere]" data-testid="deploy-phpstorm-newly-path">{path}</li>{/each}
						</ul>
						{#if result.newlyExcluded.count > SHOWN}<p class="text-muted-foreground text-xs">{t('deploy.phpstorm.more', { count: result.newlyExcluded.count - SHOWN })}</p>{/if}
					{:else}
						<p class="text-muted-foreground text-xs">{t('deploy.phpstorm.newlyNone')}</p>
					{/if}
				</div>
			{/if}
			{#if result.basePath !== undefined && result.basePath !== basePath}
				<label class="flex min-h-9 cursor-pointer items-start gap-3">
					<Checkbox class="mt-0.5" bind:checked={takeBase} aria-labelledby={fid('base')} aria-describedby={fid('base-h')} />
					<span class="flex min-w-0 flex-col gap-0.5">
						<span class="text-sm font-medium [overflow-wrap:anywhere]" id={fid('base')}>{t('deploy.phpstorm.takeBase', { path: result.basePath || '/' })}</span>
						<span class="text-muted-foreground text-xs" id={fid('base-h')}>{t('deploy.phpstorm.takeBaseHint')}</span>
					</span>
				</label>
			{/if}
		</div>
	{/if}
	<div class="flex flex-wrap gap-2">
		{#if result}
			<Button type="button" size="sm" class="max-sm:w-full" data-testid="deploy-phpstorm-apply" onclick={() => result && onapply(result, takeBase && result.basePath !== basePath)}>{t('deploy.phpstorm.apply')}</Button>
		{/if}
		<Button type="button" size="sm" variant="ghost" class="max-sm:w-full" data-testid="deploy-phpstorm-close" onclick={onclose}>{t('deploy.phpstorm.close')}</Button>
	</div>
</section>
