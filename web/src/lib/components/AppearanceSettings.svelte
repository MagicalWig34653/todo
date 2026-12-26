<script lang="ts">
	import { onMount } from 'svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import { Segmented } from '#lib/components/ui/segmented/index.js';
	import { t, type MessageKey } from '#lib/i18n/index.js';
	import { theme, type ThemeMode } from '#lib/theme.svelte.js';
	import Panel from './app/Panel.svelte';

	const modes: ThemeMode[] = ['system', 'light', 'cream', 'dark'];
	// another device may have changed the account's values since this session was loaded
	onMount(() => void theme.refresh());

</script>

<Panel title={t('appearance.title')} description={t('appearance.description')}>
	<div class="flex flex-col gap-5" data-testid="appearance">
		<p class="text-muted-foreground text-[0.8125rem]" role="status" aria-live="polite" data-testid="appearance-sync" data-state={theme.sync}>
			{t(`appearance.sync.${theme.sync}` as MessageKey)}
		</p>

		<div class="@container flex flex-col gap-2">
			<h4 class="label-mono">{t('appearance.mode')}</h4>
			<Segmented
				class="w-full @min-[30rem]:w-fit"
				wrap
				label={t('appearance.mode')}
				value={theme.mode}
				options={modes.map((m) => ({ value: m, label: t(`appearance.mode.${m}` as MessageKey), testid: `mode-${m}` }))}
				onchange={(m) => theme.setMode(m)}
			/>
		</div>

		<div class="flex flex-col gap-2">
			<h4 class="label-mono">{t('appearance.transparency')}</h4>
			<label class="flex items-center gap-3 text-sm">
				<Checkbox
					checked={theme.transparency === 'reduced'}
					onchange={(e) => theme.setTransparency(e.currentTarget.checked ? 'reduced' : 'system')}
					data-testid="transparency-toggle"
				/>
				{t('appearance.transparency.reduced')}
			</label>
			<p class="text-muted-foreground text-[0.8125rem]">{t('appearance.transparency.hint')}</p>
		</div>

		<div><Button variant="ghost" size="sm" class="h-auto min-h-8 max-w-full whitespace-normal" onclick={() => theme.resetAll()} data-testid="appearance-reset">{t('appearance.reset')}</Button></div>
	</div>
</Panel>
