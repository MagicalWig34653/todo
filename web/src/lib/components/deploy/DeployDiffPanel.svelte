<script lang="ts">
	import { api } from '#lib/api.js';
	import { t } from '#lib/i18n/index.js';
	import { deployErrorText, eolLabel, sideBySide, type DeployDiffResult } from '#lib/deploy.js';
	import { Button } from '#lib/components/ui/button/index.js';

	/**
	 * One file of the sync view side by side (card EABB035C): repo state left, server right, line endings named, the number of
	 * differences and a jump to the next one. Read only.
	 */
	let {
		targetID,
		serverPath,
		repository,
		commit,
		onclose
	}: { targetID: string; serverPath: string; repository: string; commit?: string; onclose: () => void } = $props();

	let result = $state<DeployDiffResult | null>(null);
	let error = $state('');
	let current = $state(-1);
	let body = $state<HTMLElement | null>(null);
	let panel = $state<HTMLElement | null>(null);
	const diff = $derived(result?.ok && !result.binary ? sideBySide(result.repoText, result.serverText) : null);

	$effect(() => {
		const wanted = serverPath;
		let stale = false;
		result = null;
		error = '';
		current = -1;
		panel?.scrollIntoView({ block: 'nearest' });
		api
			.deployDiff(targetID, { serverPath: wanted, repository, ref: commit })
			.then((r) => {
				if (stale) return;
				if (r.ok) result = r;
				else error = deployErrorText(r.code ?? 'deploy_failed');
			})
			.catch((e) => {
				if (!stale) error = deployErrorText(e);
			});
		return () => {
			stale = true;
		};
	});

	function next() {
		if (!diff || diff.blocks === 0) return;
		current = (current + 1) % diff.blocks;
		body?.querySelector(`[data-block="${current}"]`)?.scrollIntoView({ block: 'center' });
	}

	const left = { same: '', changed: 'bg-warning-soft', removed: 'bg-destructive/10', added: 'bg-muted/60' };
	const right = { same: '', changed: 'bg-warning-soft', removed: 'bg-muted/60', added: 'bg-success-soft' };
</script>

<section class="flex min-w-0 flex-col gap-2 rounded-xl border p-3" data-testid="deploy-diff" aria-labelledby="deploy-diff-h" bind:this={panel}>
	<div class="flex min-w-0 flex-wrap items-center gap-2">
		<h4 id="deploy-diff-h" class="min-w-0 text-sm font-semibold [overflow-wrap:anywhere]">{t('deploy.sync.diff.title', { name: serverPath })}</h4>
		<div class="ml-auto flex gap-2">
			{#if diff && diff.blocks > 0}
				<Button size="sm" variant="outline" data-testid="deploy-diff-next" onclick={next}>{t('deploy.sync.diff.next')}</Button>
			{/if}
			<Button size="sm" variant="ghost" data-testid="deploy-diff-close" onclick={onclose}>{t('deploy.sync.diff.close')}</Button>
		</div>
	</div>

	{#if error}
		<p class="text-destructive text-sm font-medium" role="alert" data-testid="deploy-diff-error">{error}</p>
	{:else if !result}
		<p class="text-muted-foreground text-sm" role="status">{t('deploy.sync.diff.loading')}</p>
	{:else if result.binary}
		<p class="text-muted-foreground text-sm">{t('deploy.sync.diff.binary')}</p>
	{:else}
		<p class="text-muted-foreground flex flex-wrap gap-x-4 text-xs" data-tabular>
			{#if diff}<span class="font-semibold" data-testid="deploy-diff-count">{t('deploy.sync.diff.count', { n: diff.blocks })}</span>{/if}
			<span data-testid="deploy-diff-eol">{t('deploy.sync.diff.eol', { repo: eolLabel(result.repoEol) || t('deploy.sync.diff.missing'), server: eolLabel(result.serverEol) || t('deploy.sync.diff.missing') })}</span>
		</p>
		{#if !diff}
			<p class="text-muted-foreground text-sm">{t('deploy.sync.diff.tooLarge')}</p>
		{:else}
			<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
			<div class="bg-background max-h-96 overflow-auto rounded-lg border" bind:this={body} tabindex="0" role="region" aria-label={t('deploy.sync.diff.title', { name: serverPath })}>
				<table class="w-full min-w-[36rem] table-fixed border-collapse font-mono text-xs">
					<colgroup><col class="w-10" /><col /><col class="w-10" /><col /></colgroup>
					<thead class="bg-muted sticky top-0 text-left font-sans">
						<tr><th class="px-2 py-1" colspan="2" scope="colgroup">{t('deploy.sync.left')}</th><th class="border-l px-2 py-1" colspan="2" scope="colgroup">{t('deploy.sync.right')}</th></tr>
					</thead>
					<tbody>
						{#each diff.rows as row, i (i)}
							<tr data-testid="deploy-diff-row" data-kind={row.kind} data-block={row.block >= 0 && diff.rows[i - 1]?.block !== row.block ? row.block : undefined} class={row.block >= 0 && row.block === current ? 'outline-ring outline-1' : ''}>
								<td class={['text-muted-foreground px-2 text-right align-top select-none', left[row.kind]]}>{row.left?.n ?? ''}</td>
								<td class={['px-1 align-top break-all whitespace-pre-wrap', left[row.kind]]}>{row.left?.text ?? ''}</td>
								<td class={['text-muted-foreground border-l px-2 text-right align-top select-none', right[row.kind]]}>{row.right?.n ?? ''}</td>
								<td class={['px-1 align-top break-all whitespace-pre-wrap', right[row.kind]]}>{row.right?.text ?? ''}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	{/if}
</section>
