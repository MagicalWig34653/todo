<script lang="ts">
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import { tick, untrack } from 'svelte';
	import type { Task } from '#lib/api.js';
	import { t } from '#lib/i18n/index.js';
	import { changeTask } from '#lib/taskChanges.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import UnsentText from '../UnsentText.svelte';
	import AlignLeft from '@lucide/svelte/icons/align-left';
	import Markdown from './Markdown.svelte';

	/**
	 * Inline editing of the task title (large heading) or description (Markdown text) in the card detail.
	 * A change saves on blur / Enter and stands there at once; Escape discards. A refused one springs back, its text waits
	 * under the field.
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
	function commit() {
		// Already closed (Escape, or Enter before the blur that follows it).
		if (!focused && !editing) return;
		const v = draft.trim();
		focused = false;
		editing = false;
		if (v === stored.trim() || (field === 'title' && !v)) {
			draft = stored;
			return;
		}
		void changeTask(task, field === 'title' ? { title: v } : { description: v }, [onchanged, workspace.refreshTasks], { key: unsent, value: v });
	}
	async function restore(text: string) {
		editing = field === 'description';
		draft = text;
		await tick();
		box?.focus();
	}
	function cancel() {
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
<UnsentText name={unsent} onrestore={restore} />
