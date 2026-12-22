<script lang="ts">
	import { t } from '#lib/i18n/index.js';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import { Input } from '#lib/components/ui/input/index.js';

	/** Projects by name with one box each, for the administrator's choices (Claude API and cloud voice); searchable when long. */
	let {
		rows,
		onflip,
		testid,
		busy = false
	}: {
		rows: { id: string; label: string; detail?: string | null; checked: boolean; disabled?: boolean }[];
		onflip: (id: string) => void;
		/** `data-testid` of each row. */
		testid: string;
		busy?: boolean;
	} = $props();

	let query = $state('');
	const shown = $derived(rows.filter((r) => r.label.toLocaleLowerCase('de').includes(query.trim().toLocaleLowerCase('de'))));
</script>

{#if rows.length > 8}
	<Input type="search" bind:value={query} placeholder={t('projectGroups.selection.search')} aria-label={t('projectGroups.selection.search')} data-testid="{testid}-search" />
{/if}
<ul class="surface-well flex flex-col divide-y divide-dotted rounded-xl px-3">
	{#each shown as row (row.id)}
		<li>
			<label class={['flex min-h-11 items-center gap-3 px-3 py-2', !row.disabled && 'cursor-pointer']} data-testid={testid} data-name={row.label}>
				<Checkbox checked={row.checked} disabled={row.disabled || busy} onchange={() => onflip(row.id)} />
				<span class="flex min-w-0 flex-col">
					<span class="text-sm [overflow-wrap:anywhere]">{row.label}</span>
					{#if row.detail}<span class="text-muted-foreground text-xs">{row.detail}</span>{/if}
				</span>
			</label>
		</li>
	{:else}
		<li class="text-muted-foreground px-3 py-2 text-sm">{t('projectGroups.selection.noMatch')}</li>
	{/each}
</ul>
