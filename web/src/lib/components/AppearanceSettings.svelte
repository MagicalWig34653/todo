<script lang="ts">
	import { onMount } from 'svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import { t, type MessageKey } from '#lib/i18n/index.js';
	import { theme, type ThemeMode } from '#lib/theme.svelte.js';
	import Panel from './app/Panel.svelte';

	const modes: ThemeMode[] = ['system', 'light', 'cream', 'dark'];
	// another device may have changed the account's values since this session was loaded
	onMount(() => void theme.refresh());

	const seg = 'min-h-9 flex-1 rounded-md px-3 text-sm font-medium transition-colors aria-checked:bg-ui-accent aria-checked:text-ui-accent-foreground hover:bg-accent aria-checked:hover:bg-ui-accent';
</script>

<Panel title={t('appearance.title')} description={t('appearance.description')}>
	<div class="flex flex-col gap-5" data-testid="appearance">
		<p class="text-muted-foreground text-[13px]" role="status" aria-live="polite" data-testid="appearance-sync" data-state={theme.sync}>
			{t(`appearance.sync.${theme.sync}` as MessageKey)}
		</p>

		<div class="flex flex-col gap-2">
			<h4 class="text-sm font-medium">{t('appearance.mode')}</h4>
			<!-- Four choices do not fit one line on a phone: two by two there. -->
			<div class="bg-muted grid grid-cols-2 gap-1 rounded-lg p-1 sm:flex" role="radiogroup" aria-label={t('appearance.mode')}>
				{#each modes as m (m)}
					<button type="button" role="radio" class={seg} aria-checked={theme.mode === m} data-testid="mode-{m}" onclick={() => theme.setMode(m)}>
						{t(`appearance.mode.${m}` as MessageKey)}
					</button>
				{/each}
			</div>
		</div>

		<div class="flex flex-col gap-2">
			<h4 class="text-sm font-medium">{t('appearance.transparency')}</h4>
			<label class="flex items-center gap-3 text-sm">
				<Checkbox
					checked={theme.transparency === 'reduced'}
					onchange={(e) => theme.setTransparency(e.currentTarget.checked ? 'reduced' : 'system')}
					data-testid="transparency-toggle"
				/>
				{t('appearance.transparency.reduced')}
			</label>
			<p class="text-muted-foreground text-[13px]">{t('appearance.transparency.hint')}</p>
		</div>

		<div><Button variant="ghost" size="sm" onclick={() => theme.resetAll()} data-testid="appearance-reset">{t('appearance.reset')}</Button></div>
	</div>
</Panel>
