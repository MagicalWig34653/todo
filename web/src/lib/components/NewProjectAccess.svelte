<script lang="ts">
	import { t } from '#lib/i18n/index.js';
	import { hasID, toggleID } from '#lib/projectGroups.js';
	import type { AccessChoice } from '#lib/newProjectAccess.js';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';

	/** Card 72C56880: own connections (Brain, Wächter …) that get the new project, in the "Projekt anlegen" dialog. */
	let { choices, selected = $bindable() }: { choices: AccessChoice[]; selected: string[] } = $props();
</script>

<fieldset class="flex min-w-0 flex-col gap-1" data-testid="new-project-access">
	<legend class="text-xs font-semibold">{t('newProjectAccess.title')}</legend>
	<p class="text-muted-foreground text-xs">{t('newProjectAccess.hint')}</p>
	<div class="flex max-h-48 flex-col overflow-auto">
		{#each choices as c (c.grantID)}
			<label class="hover:bg-accent flex min-h-10 cursor-pointer items-center gap-2.5 rounded-md px-2 text-sm">
				<Checkbox checked={hasID(selected, c.grantID) || (c.automatic && !c.brain)} disabled={c.automatic && !c.brain} onchange={() => (selected = toggleID(selected, c.grantID))} data-testid="new-project-access-grant" data-name={c.name} />
				<span class="flex min-w-0 flex-col">
					<span class="break-words">{c.name}</span>
					{#if c.brain || c.automatic}
						<span class="text-muted-foreground text-xs">{c.brain && c.automatic ? t('newProjectAccess.mandateOnly') : t(c.brain ? 'newProjectAccess.brain' : 'newProjectAccess.automatic')}</span>
					{/if}
				</span>
			</label>
		{/each}
	</div>
</fieldset>
