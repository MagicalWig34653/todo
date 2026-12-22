<script lang="ts">
	import type { PipelineDeployment } from '#lib/api.js';
	import { t } from '#lib/i18n/index.js';
	import { clockTime } from '#lib/clockTime.js';
	import Check from '@lucide/svelte/icons/check';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import UserRound from '@lucide/svelte/icons/user-round';

	/** "Läuft bei dir": per project and target the running version and who has the next step. `landed` rings once for a new version. */
	let { deployments, ref, me, landed = [] }: { deployments: PipelineDeployment[]; ref: Date; me: string | null; landed?: string[] } = $props();

	const key = (d: PipelineDeployment) => `${d.projectID ?? d.project}:${d.target}`;
	// No "arrived" ring and check next to a target that hangs.
	const arrived = (d: PipelineDeployment) => !d.stuck && landed.includes(key(d));
	const yours = (d: PipelineDeployment) => Boolean(me && d.next?.personID?.toLowerCase() === me.toLowerCase());
</script>

<ul class="grid gap-1.5">
	{#each deployments as deployment (key(deployment))}
		{@const time = clockTime(deployment.since, ref)}
		<li class={['surface-well min-w-0 rounded-xl border border-transparent p-2.5 text-xs [overflow-wrap:anywhere]', deployment.stuck && 'border-l-warning border-l-4', arrived(deployment) && 'landed']}
			data-testid="pipeline-deployment" data-landed={arrived(deployment) || undefined}>
			<p class="text-sm font-semibold">{deployment.project} · {deployment.target}</p>
			<p class="flex items-start gap-1.5">
				{#if arrived(deployment)}<Check class="text-success mt-0.5 size-3.5 shrink-0" aria-hidden="true" />{/if}
				<span>{deployment.version?.trim() ? t('pipelineOverview.running.version', { version: deployment.version }) : t('pipelineOverview.running.unknown')}{#if time}{' · '}{t('pipelineOverview.sinceTime', { time })}{/if}</span>
			</p>
			{#if deployment.pendingVersion}<p class="text-muted-foreground">{t('pipelineOverview.pendingHere', { version: deployment.pendingVersion })}</p>{/if}
			{#if deployment.next}
				<p class={['mt-1 flex items-start gap-1.5 font-semibold', yours(deployment) ? 'text-ui-accent-ink' : 'text-muted-foreground']}>
					<UserRound class="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
					<span>{yours(deployment) ? t('pipelineOverview.nextYou') : t('pipelineOverview.nextOther', { person: deployment.next.person })}{#if deployment.next.text}: {deployment.next.text}{/if}</span>
				</p>
			{/if}
			{#if deployment.stuck}
				<p class="text-warning-ink mt-1 flex items-start gap-1.5 font-semibold"><TriangleAlert class="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />{deployment.stuck.reason}</p>
			{/if}
		</li>
	{/each}
</ul>

<style>
	.landed { animation: landed-ring 1.5s ease-out 1; }
	@keyframes landed-ring {
		0% { box-shadow: 0 0 0 0 var(--success); }
		70% { box-shadow: 0 0 0 0.6rem transparent; }
		100% { box-shadow: 0 0 0 0 transparent; }
	}
	@media (prefers-reduced-motion: reduce) {
		.landed { animation: none; border-color: var(--success); }
	}
</style>
