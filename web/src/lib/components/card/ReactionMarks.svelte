<script lang="ts">
	import { t } from '#lib/i18n/index.js';
	import { PERSON_REACTIONS, reactionGroups, reactionTitle, type Reaction, type ReactionKind } from '#lib/reactions.js';
	import Check from '@lucide/svelte/icons/check';
	import Forward from '@lucide/svelte/icons/forward';
	import Hourglass from '@lucide/svelte/icons/hourglass';
	import CheckCheck from '@lucide/svelte/icons/check-check';
	import SmilePlus from '@lucide/svelte/icons/smile-plus';

	/**
	 * Small marks under a chat message, like reactions in a messenger (card 8727B0D2): arrived, passed on (to whom),
	 * working, done. The tooltip says what and by whom. With `ontoggle` a person adds or takes back their own mark.
	 */
	let { reactions, mineID, ontoggle }: { reactions?: Reaction[] | null; mineID?: string | null; ontoggle?: (kind: ReactionKind, on: boolean) => unknown } = $props();
	const icons = { received: Check, forwarded: Forward, working: Hourglass, done: CheckCheck };
	const groups = $derived(reactionGroups(reactions));
	const isMine = (kind: ReactionKind) => !!mineID && (reactions ?? []).some((r) => r.kind === kind && r.actorKind === 'person' && r.actorID === mineID);
	let picking = $state(false);
</script>

{#if groups.length || ontoggle}
	<span class="flex flex-wrap items-center gap-1" data-testid="reactions">
		{#each groups as g (g.kind)}
			{@const Icon = icons[g.kind]}
			{@const title = reactionTitle(g, t)}
			{@const mine = isMine(g.kind)}
			{#if ontoggle && mine}
				<button type="button" {title} aria-label={t('reactions.remove', { what: title })} onclick={() => ontoggle(g.kind, false)} data-testid="reaction" data-kind={g.kind} class="border-ui-accent bg-ui-accent-soft text-foreground inline-flex h-6 min-w-6 border items-center justify-center gap-0.5 rounded-full px-1 text-xs">
					<Icon class="size-3.5" aria-hidden="true" />{#if g.items.length > 1}<span>{g.items.length}</span>{/if}
				</button>
			{:else}
				<span {title} aria-label={title} role="img" data-testid="reaction" data-kind={g.kind} class="border-border bg-background text-foreground/80 inline-flex h-6 min-w-6 border items-center justify-center gap-0.5 rounded-full px-1 text-xs">
					<Icon class="size-3.5" aria-hidden="true" />{#if g.items.length > 1}<span>{g.items.length}</span>{/if}
				</span>
			{/if}
		{/each}
		{#if ontoggle}
			{#if picking}
				{#each PERSON_REACTIONS.filter((k) => !isMine(k)) as kind (kind)}
					{@const Icon = icons[kind]}
					<button type="button" title={t(`reactions.${kind}`)} aria-label={t(`reactions.${kind}`)} onclick={() => { picking = false; ontoggle(kind, true); }} data-testid="reaction-pick" data-kind={kind} class="text-muted-foreground hover:bg-accent inline-flex size-6 items-center justify-center rounded-full">
						<Icon class="size-3.5" aria-hidden="true" />
					</button>
				{/each}
			{:else}
				<button type="button" title={t('reactions.add')} aria-label={t('reactions.add')} onclick={() => (picking = true)} data-testid="reaction-add" class="text-muted-foreground hover:bg-accent inline-flex size-6 items-center justify-center rounded-full">
					<SmilePlus class="size-3.5" aria-hidden="true" />
				</button>
			{/if}
		{/if}
	</span>
{/if}
