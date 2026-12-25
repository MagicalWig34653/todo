<script lang="ts">
	import { tick, type Snippet } from 'svelte';
	import type { Assignee } from '#lib/api.js';
	import { activeTrigger, applyPick, cardToken, filterCards, filterPeople, userToken } from '#lib/chatRefs.js';
	import { t } from '#lib/i18n/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import ChatField from '../card/ChatField.svelte';

	interface Props {
		value: string;
		placeholder: string;
		label: string;
		hint: string;
		onsend: () => void;
		/** Sending is not possible right now; the text stays. */
		blocked?: boolean;
		leading?: Snippet;
		tone?: 'api' | 'runner';
		/** Lazy: asked the first time `#` is typed. */
		loadCards: () => Promise<{ id: string; title: string }[]>;
		/** Lazy: asked the first time `@` is typed (empty for roles that may not list people). */
		loadPeople: () => Promise<Assignee[]>;
	}
	let { value = $bindable(''), placeholder, label, hint, onsend, blocked = false, leading, tone, loadCards, loadPeople }: Props = $props();

	let textarea = $state<HTMLTextAreaElement | null>(null);
	let caret = $state(0);
	let cards = $state<{ id: string; title: string }[]>([]);
	let people = $state<Assignee[]>([]);
	let askedCards = false;
	let askedPeople = false;
	let dismissedAt = $state<number | null>(null);
	let active = $state(0);

	const trigger = $derived(activeTrigger(value, Math.min(caret, value.length)));
	const options = $derived.by(() => {
		if (!trigger || dismissedAt === trigger.start) return [];
		return trigger.kind === 'card'
			? filterCards(cards, trigger.query).map((c) => ({ id: c.id, label: c.title, token: cardToken(c.title, c.id) }))
			: filterPeople(people, trigger.query).map((p) => ({ id: p.userID, label: p.displayName, token: userToken(p.displayName, p.userID) }));
	});
	const open = $derived(options.length > 0);
	const listID = `chat-pick-${Math.random().toString(36).slice(2, 8)}`;

	$effect(() => {
		if (!trigger) return;
		if (trigger.kind === 'card' && !askedCards) {
			askedCards = true;
			loadCards().then((c) => (cards = c)).catch(() => (askedCards = false));
		} else if (trigger.kind === 'user' && !askedPeople) {
			askedPeople = true;
			loadPeople().then((p) => (people = p)).catch(() => (askedPeople = false));
		}
	});
	$effect(() => {
		void trigger?.query;
		active = 0;
	});
	$effect(() => {
		if (!textarea) return;
		textarea.setAttribute('role', 'combobox');
		textarea.setAttribute('aria-autocomplete', 'list');
		textarea.setAttribute('aria-expanded', String(open));
		textarea.setAttribute('aria-controls', listID);
		if (open) textarea.setAttribute('aria-activedescendant', `${listID}-${active}`);
		else textarea.removeAttribute('aria-activedescendant');
	});

	function syncCaret() {
		caret = textarea?.selectionStart ?? value.length;
	}
	async function pick(i: number) {
		const o = options[i];
		if (!o || !trigger) return;
		const next = applyPick(value, trigger, o.token);
		value = next.text;
		await tick();
		textarea?.focus();
		textarea?.setSelectionRange(next.caret, next.caret);
		caret = next.caret;
	}
	function onfield(e: KeyboardEvent) {
		if (!open || e.isComposing) return;
		if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			e.preventDefault();
			active = (active + (e.key === 'ArrowDown' ? 1 : options.length - 1)) % options.length;
		} else if (e.key === 'Enter' || e.key === 'Tab') {
			e.preventDefault();
			void pick(active);
		} else if (e.key === 'Escape' && trigger) {
			e.preventDefault();
			e.stopPropagation();
			dismissedAt = trigger.start;
		}
	}
</script>

<form
	class="relative flex flex-col gap-1"
	onsubmit={(e) => {
		e.preventDefault();
		if (value.trim() && !blocked) onsend();
	}}
>
	{#if open}
		<ul
			id={listID}
			role="listbox"
			aria-label={trigger?.kind === 'card' ? t('chat.pick.card') : t('chat.pick.person')}
			class="surface-module text-popover-foreground absolute bottom-full left-0 z-10 mb-1 max-h-56 w-full max-w-sm overflow-auto rounded-xl p-1"
			data-testid="chat-picker"
		>
			{#each options as o, i (o.id)}
				<li id="{listID}-{i}" role="option" aria-selected={i === active}>
					<Button
						variant="ghost"
						tabindex={-1}
						class={['h-auto min-h-9 w-full justify-start rounded-lg px-2 font-normal', i === active && 'bg-accent']}
						onmousedown={(e: MouseEvent) => e.preventDefault()}
						onclick={() => pick(i)}
					>
						<span class="text-muted-foreground" aria-hidden="true">{trigger?.kind === 'card' ? '#' : '@'}</span><span class="truncate">{o.label}</span>
					</Button>
				</li>
			{/each}
		</ul>
	{/if}
	<ChatField bind:value bind:textarea {placeholder} {label} sendLabel={t('chat.send')} {onsend} {leading} {tone} canSend={!blocked && value.trim().length > 0} maxlength={10000} {onfield} oncaret={syncCaret} fieldTestid="chat-input" sendTestid="chat-send" />
	<p class="text-muted-foreground px-3 text-xs">{hint}</p>
</form>
