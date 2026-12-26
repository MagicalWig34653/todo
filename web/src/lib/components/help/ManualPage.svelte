<script lang="ts">
	import LoadFailed from '#lib/components/app/LoadFailed.svelte';
	import { t } from '#lib/i18n/index.js';
	import { instance, type ManualDoc } from '#lib/instance.js';
	import { parseMarkdown } from '#lib/miniMarkdown.js';
	import MarkdownInline from '#lib/components/card/MarkdownInline.svelte';
	import MarkdownTable from '#lib/components/card/MarkdownTable.svelte';
	import { Card } from '#lib/components/ui/card/index.js';
	import { Select } from '#lib/components/ui/select/index.js';

	let doc = $state<ManualDoc | null>(null);
	let failed = $state(false);
	let section = $state('');
	/** Counts the retries, so that the manual is asked for again. */
	let tries = $state(0);

	$effect(() => {
		const s = section;
		void tries;
		failed = false;
		instance.manual(s || undefined).then(
			(d) => (doc = d),
			() => (failed = true)
		);
	});
	// HTML comments (the version marker) are for agents; the version is shown above in words.
	const blocks = $derived(doc ? parseMarkdown(doc.content.replace(/<!--[\s\S]*?-->/g, '')) : []);
</script>

<div class="flex flex-col gap-4" data-testid="agent-manual">
	<p class="text-muted-foreground text-sm">{t('manual.intro')}</p>
	{#if failed}
		<LoadFailed text={t('manual.failed')} onretry={() => tries++} />
	{:else if !doc}
		<Card loading />
	{:else}
		<div class="flex flex-wrap items-center gap-3 text-sm">
			<span class="text-muted-foreground" data-testid="manual-version">{t('manual.version', { version: String(doc.version) })}</span>
			<label class="flex items-center gap-2">{t('manual.section')}
				<Select bind:value={section} class="w-auto">
					<option value="">{t('manual.all')}</option>
					{#each doc.sections as s (s.id)}<option value={s.id}>{s.title}</option>{/each}
				</Select>
			</label>
		</div>
		<Card class="flex flex-col gap-3 text-sm [overflow-wrap:anywhere] sm:p-5" data-testid="manual-content">
			{#each blocks as b, i (i)}
				{#if b.kind === 'heading'}
					<h3 class={b.level === 1 ? 'text-lg font-semibold' : 'text-base font-semibold'}><MarkdownInline parts={b.inline} /></h3>
				{:else if b.kind === 'paragraph'}
					<p><MarkdownInline parts={b.inline} /></p>
				{:else if b.kind === 'list'}
					<ul class="list-disc pl-5">{#each b.items as it, j (j)}<li><MarkdownInline parts={it} /></li>{/each}</ul>
				{:else if b.kind === 'table'}
					<MarkdownTable head={b.head} rows={b.rows} />
				{:else}
					<pre class="surface-well overflow-x-auto rounded-xl p-3 font-mono text-xs"><code>{b.text}</code></pre>
				{/if}
			{/each}
		</Card>
	{/if}
</div>
