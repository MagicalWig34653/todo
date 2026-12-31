<script lang="ts" module>
	export const productionButton = 'bg-none bg-destructive text-background hover:text-background dark:text-background';
</script>

<script lang="ts">
	import { t } from '#lib/i18n/index.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';

	let { band = false, testID = 'deploy-production-stage' }: { band?: boolean; testID?: string } = $props();
</script>

{#if band}
	<p class="bg-destructive text-background flex items-center gap-2 rounded-2xl px-3 py-2 text-sm font-semibold" data-testid="deploy-production-band">
		<TriangleAlert class="size-4 shrink-0" aria-hidden="true" />
		{t('deploy.prod.banner')}
	</p>
{:else}
	<Badge variant="destructive" data-testid={testID}>
		<TriangleAlert aria-hidden="true" />
		{t('deploy.stage.prod')}
	</Badge>
{/if}
