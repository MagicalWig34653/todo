<script lang="ts">
	import { api } from '#lib/api.js';
	import { t } from '#lib/i18n/index.js';
	import { deployErrorText, partialDiffSelection, sideBySide, type DeployDiffResult, type DeployPartialUpload } from '#lib/deploy.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Card } from '#lib/components/ui/card/index.js';

	/**
	 * A read-only diff with the effect on the server. Desktop shows both sides and mobile uses a single column.
	 */
	let {
		targetID,
		serverPath,
		repository,
		commit,
		serverLabel = '',
		selection,
		onsection,
		fetchBlocks = [],
		onfetchblock,
		onclose
	}: { targetID: string; serverPath: string; repository: string; commit?: string; serverLabel?: string; selection?: DeployPartialUpload; onsection?: (selection: DeployPartialUpload | null) => void; fetchBlocks?: DeployPartialUpload[]; onfetchblock?: (selection: DeployPartialUpload) => void; onclose: () => void } = $props();

	let result = $state<DeployDiffResult | null>(null);
	let error = $state('');
	let current = $state(0);
	let cssMode = $state(false);
	let body = $state<HTMLElement | null>(null);
	let panel = $state<HTMLElement | null>(null);
	const isCSS = $derived(serverPath.toLowerCase().endsWith('.css'));
	const diff = $derived(result?.ok && !result.binary
		? sideBySide(cssMode ? rules(result.repoText) : result.repoText, cssMode ? rules(result.serverText) : result.serverText)
		: null);
	const section = $derived(!cssMode && diff && result ? partialDiffSelection(diff, current, result) : null);

	function rules(text?: string): string | undefined {
		if (text == null) return undefined;
		const sheet = new CSSStyleSheet();
		sheet.replaceSync(text);
		const rows: string[] = [];
		function visit(list: CSSRuleList, parents: string[]) {
			for (const rule of list) {
				const serialized = rule.cssText;
				if (rule instanceof CSSGroupingRule && rule.cssRules.length) {
					const label = serialized.slice(0, serialized.indexOf('{')).trim();
					visit(rule.cssRules, [...parents, label]);
				} else rows.push([...parents, serialized.replace(/\s*\r?\n\s*/g, ' ')].join(' › '));
			}
		}
		visit(sheet.cssRules, []);
		return rows.join('\n');
	}

	$effect(() => {
		const wanted = serverPath;
		let stale = false;
		result = null;
		error = '';
		current = 0;
		cssMode = false;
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

	const fetching = $derived(!!section && fetchBlocks.some((b) => b.serverStart === section.serverStart && b.repoStart === section.repoStart));

	function next() {
		if (!diff || diff.blocks === 0) return;
		current = (current + 1) % diff.blocks;
		Array.from(body?.querySelectorAll(`[data-block="${current}"]`) ?? [])
			.find((row) => row.getClientRects().length > 0)?.scrollIntoView({ block: 'center' });
	}

	const serverEffect = { same: '', changed: 'bg-destructive/10', removed: 'bg-muted/60', added: 'bg-destructive/10' };
	const localEffect = { same: '', changed: 'bg-success-soft', removed: 'bg-success-soft', added: 'bg-muted/60' };
</script>

<section class="surface-module flex min-w-0 flex-col gap-2 rounded-2xl p-4" data-testid="deploy-diff" aria-labelledby="deploy-diff-h" bind:this={panel}>
	<div class="flex min-w-0 flex-wrap items-center gap-2">
		<h4 id="deploy-diff-h" class="min-w-0 text-sm font-semibold [overflow-wrap:anywhere]">{t('deploy.sync.diff.title', { name: serverPath })}</h4>
		<div class="ml-auto flex flex-wrap gap-2">
			{#if isCSS && result && !result.binary}
				<div class="flex flex-wrap gap-1" role="group" aria-label={t('deploy.variant.diffMode')}>
					<Button size="sm" variant={cssMode ? 'ghost' : 'secondary'} aria-pressed={!cssMode} onclick={() => { cssMode = false; current = 0; }}>{t('deploy.variant.lineDiff')}</Button>
					<Button size="sm" variant={cssMode ? 'secondary' : 'ghost'} aria-pressed={cssMode} onclick={() => { cssMode = true; current = 0; }}>{t('deploy.variant.cssRules')}</Button>
				</div>
			{/if}
			<!-- Only with something to jump to (abnahme R2, B3): one difference shows at once. -->
			{#if diff && diff.blocks > 1}
				<Button size="sm" variant="outline" data-testid="deploy-diff-next" onclick={next}>{t('deploy.sync.diff.next')}</Button>
			{/if}
			<Button size="sm" variant="ghost" data-testid="deploy-diff-close" onclick={onclose}>{t('deploy.sync.diff.close')}</Button>
		</div>
	</div>

	{#if error}
		<p class="text-destructive text-sm font-medium" role="alert" data-testid="deploy-diff-error">{error}</p>
	{:else if !result}
		<Card loading aria-label={t('deploy.sync.diff.loading')} />
	{:else if result.binary}
		<p class="text-muted-foreground text-sm">{t('deploy.sync.diff.binary')}</p>
	{:else}
		<p class="text-muted-foreground flex flex-wrap gap-x-4 text-xs" data-tabular>
			{#if diff}<span class="font-semibold" data-testid="deploy-diff-count">{t('deploy.sync.diff.count', { n: diff.blocks })}</span>{/if}
			<span>{t('deploy.variant.diffLegend')}</span>
		</p>
		{#if !diff}
			<p class="text-muted-foreground text-sm">{t('deploy.sync.diff.tooLarge')}</p>
		{:else}
			<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
			<div class="surface-well max-h-96 overflow-auto rounded-xl" bind:this={body} tabindex="0" role="region" aria-label={t('deploy.sync.diff.title', { name: serverPath })}>
				<table class="hidden w-full table-fixed border-collapse font-mono text-xs sm:table">
					<colgroup><col class="w-10" /><col /><col class="w-10" /><col /></colgroup>
					<thead class="bg-muted sticky top-0 text-left font-sans">
						<tr><th class="px-2 py-1" colspan="2" scope="colgroup">{t('deploy.variant.diffLocal')}</th><th class="border-l px-2 py-1" colspan="2" scope="colgroup">{t('deploy.variant.server', { target: serverLabel })}</th></tr>
					</thead>
					<tbody>
						{#each diff.rows as row, i (i)}
							<tr data-testid="deploy-diff-row" data-kind={row.kind} data-block={row.block >= 0 && diff.rows[i - 1]?.block !== row.block ? row.block : undefined} class={row.block >= 0 && row.block === current ? 'outline-ring outline-1' : ''}>
								<td class={['text-muted-foreground px-2 text-right align-top select-none', localEffect[row.kind]]}>{row.left?.n ?? ''}</td>
								<td class={['px-1 align-top break-all whitespace-pre-wrap', localEffect[row.kind]]}>{#if row.left && row.kind !== 'same'}<span aria-label={t('deploy.variant.diffAdded')}>+ </span>{/if}{row.left?.text ?? ''}</td>
								<td class={['text-muted-foreground border-l px-2 text-right align-top select-none', serverEffect[row.kind]]}>{row.right?.n ?? ''}</td>
								<td class={['px-1 align-top break-all whitespace-pre-wrap', serverEffect[row.kind]]}>{#if row.right && row.kind !== 'same'}<span aria-label={t('deploy.variant.diffRemoved')}>− </span>{/if}{row.right?.text ?? ''}</td>
							</tr>
						{/each}
					</tbody>
				</table>
				<div class="font-mono text-xs sm:hidden">
					{#each diff.rows as row, i (i)}
						<div data-block={row.block >= 0 && diff.rows[i - 1]?.block !== row.block ? row.block : undefined}
							class={row.block >= 0 && row.block === current ? 'outline-ring outline-1' : ''}>
							{#if row.right && row.kind !== 'same'}
								<p class="bg-destructive/10 px-2 py-0.5 whitespace-pre-wrap [overflow-wrap:anywhere]">
									<span aria-label={t('deploy.variant.diffRemoved')}>− </span>{row.right.text}
								</p>
							{/if}
							{#if row.left}
								<p class={['px-2 py-0.5 whitespace-pre-wrap [overflow-wrap:anywhere]', row.kind !== 'same' && 'bg-success-soft']}>
									{#if row.kind !== 'same'}<span aria-label={t('deploy.variant.diffAdded')}>+ </span>{:else}<span aria-hidden="true">  </span>{/if}{row.left.text}
								</p>
							{/if}
						</div>
					{/each}
				</div>
			</div>
			{#if (onsection || onfetchblock) && section}
				<div class="flex flex-wrap items-center gap-2 text-sm">
					<span class="text-muted-foreground">{current + 1} / {diff.blocks}</span>
					{#if onfetchblock}<Button size="sm" variant={fetching ? 'secondary' : 'outline'} aria-pressed={fetching} data-testid="deploy-diff-fetch-block" onclick={() => onfetchblock(section)}>{t(fetching ? 'deploy.variant.fetchSectionClear' : 'deploy.variant.fetchSection')}</Button>{/if}
					{#if onsection}<Button size="sm" variant="outline" onclick={() => onsection?.(section)}>{t('deploy.variant.partialSection')}</Button>{/if}
					{#if selection && onsection}<Button size="sm" variant="ghost" onclick={() => onsection?.(null)}>{t('deploy.variant.partialClear')}</Button>{/if}
				</div>
			{/if}
		{/if}
	{/if}
</section>
