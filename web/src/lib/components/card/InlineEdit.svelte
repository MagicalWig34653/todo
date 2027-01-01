<script lang="ts">
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import { onDestroy, tick, untrack } from 'svelte';
	import type { Task } from '#lib/api.js';
	import { t } from '#lib/i18n/index.js';
	import { instant } from '#lib/instant.svelte.js';
	import { changeTask, taskKey } from '#lib/taskChanges.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Message } from '#lib/components/ui/message/index.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import UnsentText from '../UnsentText.svelte';
	import AlignLeft from '@lucide/svelte/icons/align-left';
	import Markdown from './Markdown.svelte';

	/**
	 * Inline editing of the task title (large heading) or description (Markdown text) in the card detail.
	 * A change saves on blur / Enter and stands there at once; Escape discards. When the server refuses, the card springs
	 * back everywhere else; the field stays open with the typed text and says why.
	 */
	let {
		task,
		field,
		editable = true,
		onchanged
	}: { task: Task; field: 'title' | 'description'; editable?: boolean; onchanged: () => unknown } = $props();

	const stored = $derived((field === 'title' ? task.title : (task.description ?? '')) as string);
	let draft = $state('');
	let focused = $state(false);
	let editing = $state(false);
	let box = $state<HTMLTextAreaElement | null>(null);

	// Follow the stored value (live refresh) unless the person is typing: a focused field nobody has typed in follows too.
	let followed = '';
	$effect(() => {
		const v = stored;
		untrack(() => {
			if (!editing && (!focused || draft === followed)) draft = v;
			followed = v;
		});
	});

	const unsent = $derived(`${field}:${task.id}`);
	/** The refused text the field holds; it is kept until it is sent again or discarded. */
	let held = $state<string | null>(null);
	const refused = $derived(instant.unsent(unsent).find((u) => u.text === held));
	// Once nothing of this card is on its way any more: a later change may still be the one that counts.
	$effect(() => {
		const last = instant.unsent(unsent).at(-1)?.text;
		if (!last || instant.pending(taskKey(task.id))) return;
		untrack(() => {
			if (held === null && !focused && !editing && draft === stored) hold(last);
		});
	});
	let open = true;
	onDestroy(() => (open = false));
	function hold(text: string) {
		held = draft = text;
		editing = true;
	}
	function release(sent?: string) {
		if (held !== null) instant.take(unsent, held);
		if (sent !== undefined) instant.take(unsent, sent);
		held = null;
	}

	function commit() {
		// Already closed (Escape, or Enter before the blur that follows it).
		if (!focused && !editing) return;
		const v = draft.trim();
		focused = false;
		editing = false;
		if (v === stored.trim() || (field === 'title' && !v)) {
			release();
			draft = stored;
			return;
		}
		release(v);
		const id = task.id;
		// While this field is there it says why itself; the notice of the page is for when the person has left it.
		const said = () => open && task.id === id;
		void changeTask(task, field === 'title' ? { title: v } : { description: v }, [onchanged, workspace.refreshTasks], { key: unsent, value: v }, said);
	}
	async function restore(text: string) {
		hold(text);
		await tick();
		box?.focus();
	}
	function cancel() {
		if (held !== null) instant.discard(unsent, held);
		release();
		draft = stored;
		focused = false;
		editing = false;
	}
	function keydown(e: KeyboardEvent) {
		if (e.key === 'Escape') {
			e.preventDefault();
			e.stopPropagation();
			cancel();
			(e.currentTarget as HTMLElement).blur();
		} else if (e.key === 'Enter' && (field === 'title' ? !e.shiftKey : e.metaKey || e.ctrlKey)) {
			e.preventDefault();
			(e.currentTarget as HTMLElement).blur();
		}
	}
	async function startEdit() {
		if (!editable) return;
		editing = true;
		await tick();
		box?.focus();
	}
</script>

{#if field === 'title'}
	<Textarea
		{@attach (node: HTMLTextAreaElement) => {
			box = node;
		}}
		bind:value={draft}
		rows={1}
		class="field-sizing-content min-h-0 min-w-0 resize-none bg-transparent! px-2 py-1 !text-[min(1.75rem,9vw)] leading-tight font-normal tracking-tight shadow-none! [overflow-wrap:anywhere] hover:bg-accent! focus:bg-background! md:!text-[2.125rem]"
		aria-label={t('card.title.edit')}
		readonly={!editable}
		data-testid="card-title"
		onfocus={() => (focused = true)}
		onblur={commit}
		onkeydown={keydown}
	/>
{:else if editing}
	<Textarea
		{@attach (node: HTMLTextAreaElement) => {
			box = node;
		}}
		bind:value={draft}
		rows={4}
		class="field-sizing-content min-h-24 shrink-0 resize-y"
		placeholder={t('card.description.placeholder')}
		aria-label={t('card.description.edit')}
		data-testid="card-description-input"
		onfocus={() => (focused = true)}
		onblur={commit}
		onkeydown={keydown}
	/>
	<p class="text-muted-foreground text-xs">{t('card.description.hint')}</p>
{:else}
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div
		class={['hover:bg-accent -mx-2 flex min-h-9 shrink-0 items-start gap-3 rounded-lg px-2 py-1.5', editable && 'cursor-text']}
		role={editable ? 'button' : undefined}
		tabindex={editable ? 0 : undefined}
		aria-label={editable ? t('card.description.edit') : undefined}
		data-testid="card-description-view"
		onclick={startEdit}
		onkeydown={(e) => { if (editable && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); void startEdit(); } }}
	>
		<AlignLeft class="text-muted-foreground mt-0.5 size-4 shrink-0" aria-hidden="true" />
		{#if stored.trim()}
			<div class="min-w-0 flex-1" data-testid="card-description"><Markdown text={stored} /></div>
		{:else}
			<span class="text-muted-foreground text-sm">{t('card.description')}</span>
		{/if}
	</div>
{/if}
{#if refused}
	<Message tone="error" data-testid="field-refused">
		{t(refused.unsure ? 'instant.fieldUnsure' : 'instant.field', { reason: refused.reason })}
		{#snippet action()}
			<span class="flex flex-wrap gap-1">
				<Button size="sm" variant="outline" onmousedown={(e: MouseEvent) => e.preventDefault()} onclick={() => { focused = true; commit(); }}>{t('instant.field.retry')}</Button>
				<Button size="sm" variant="ghost" onmousedown={(e: MouseEvent) => e.preventDefault()} onclick={cancel}>{t('instant.unsent.discard')}</Button>
			</span>
		{/snippet}
	</Message>
{/if}
<UnsentText name={unsent} shown={held ?? undefined} onrestore={restore} />
