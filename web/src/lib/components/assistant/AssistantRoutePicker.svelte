<script lang="ts">
	import type { AssistantChatStatus, AssistantRouteName } from '#lib/api.js';
	import { t } from '#lib/i18n/index.js';
	import { apiReason, apiUsage, routeOf, runnerReason } from '#lib/sideAssistant.js';
	import { MenuItem } from '#lib/components/ui/menu-item/index.js';
	import { RouteMark } from '#lib/components/ui/route-mark/index.js';
	import Popover from '../app/Popover.svelte';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';

	/** The key inside the question field: shows who answers and opens the choice. Unusable ways stay listed with the reason. */
	let { status, busy = false, onchoose }: { status: AssistantChatStatus; busy?: boolean; onchoose: (route: AssistantRouteName) => void } = $props();
	const route = $derived(routeOf(status));
	const reasons = $derived({ api: apiReason(status), runner: runnerReason(status) });
	const name = $derived(t(`assistantChat.route.name.${route}`));
</script>

<Popover
	label={t('assistantChat.route.button', { route: name })}
	testid="assistant-route"
	class={[
		'tactile-flat rounded-tag inline-flex min-h-11 shrink-0 items-center gap-1.5 self-end pr-2 pl-2 text-sm font-bold menu:min-h-9',
		route === 'api' ? 'bg-route-api-soft text-route-api' : 'bg-route-runner-soft text-route-runner'
	].join(' ')}
	panelClass="w-80"
>
	{#snippet trigger()}
		<RouteMark {route} muted={!!reasons[route]} />
		{name}
		<ChevronDown class="size-3.5" aria-hidden="true" />
	{/snippet}
	{#snippet children(close)}
		<p class="label-mono px-2.5 py-1.5">{t('assistantChat.route.question')}</p>
		<div class="flex flex-col gap-1" data-testid="assistant-route-menu">
			{#each ['api', 'runner'] as const as option (option)}
				<MenuItem
					pressed={route === option}
					disabled={busy}
					testid="assistant-route-{option}"
					onclick={() => {
						close();
						if (option !== route) onchoose(option);
					}}
				>
					<span class="flex min-w-0 flex-1 items-start gap-2.5 py-2">
						<RouteMark route={option} muted={!!reasons[option]} class="size-7" />
						<span class="flex min-w-0 flex-col items-start gap-0.5 whitespace-normal">
							<span class="font-bold">{t(`assistantChat.route.name.${option}`)}</span>
							<span class="text-muted-foreground text-xs">{t(`assistantChat.route.about.${option}`)}</span>
							{#if option === 'api' && apiUsage(status)}
								<span class="text-muted-foreground text-xs" data-testid="assistant-route-usage">{apiUsage(status)}</span>
							{/if}
							{#if reasons[option]}
								<span class="bg-warning-soft text-foreground rounded-tag px-2 py-0.5 text-xs font-semibold" data-testid="assistant-route-reason-{option}">{reasons[option]}</span>
							{/if}
						</span>
					</span>
				</MenuItem>
			{/each}
		</div>
	{/snippet}
</Popover>
