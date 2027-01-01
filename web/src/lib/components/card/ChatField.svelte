<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import type { Snippet } from 'svelte';
	import SendHorizontal from '@lucide/svelte/icons/send-horizontal';

	/**
	 * One rounded message field: growing textarea with the actions (paperclip) and the round send button inside the
	 * container, at the right and aligned with the last line. The send button is always visible; it is muted while the
	 * field is empty. Cmd/Ctrl+Enter sends, plain Enter sends when `enterSends` (Shift+Enter always inserts a line break).
	 * Lives inside a form: the button submits it, the keys call `onsend`.
	 */
	interface Props {
		value: string;
		placeholder: string;
		label: string;
		sendLabel: string;
		onsend: () => void;
		/** Disabled while a request runs. */
		busy?: boolean;
		/** Sending is allowed (not empty, valid); defaults to a non-blank value. */
		canSend?: boolean;
		enterSends?: boolean;
		maxlength?: number;
		fieldTestid?: string;
		sendTestid?: string;
		actions?: Snippet;
		/** Control at the left inside the field (the assistant's route key). */
		leading?: Snippet;
		/** Border in the colour of who answers. */
		tone?: 'api' | 'runner';
		/** The field itself, e.g. for the caret position of a mention picker. */
		textarea?: HTMLTextAreaElement | null;
		/** Sees every key first; `preventDefault()` keeps ChatField from sending (an open picker takes Enter). */
		onfield?: (e: KeyboardEvent) => void;
		/** The caret may have moved (typing, click, arrow keys, focus). */
		oncaret?: () => void;
	}
	let { value = $bindable(''), placeholder, label, sendLabel, onsend, busy = false, canSend, enterSends = true, maxlength, fieldTestid, sendTestid, actions, leading, tone, textarea = $bindable(null), onfield, oncaret }: Props = $props();
	const ready = $derived((canSend ?? value.trim().length > 0) && !busy);

	function key(e: KeyboardEvent) {
		onfield?.(e);
		if (e.defaultPrevented || e.key !== 'Enter' || e.isComposing) return;
		if (e.metaKey || e.ctrlKey || (enterSends && !e.shiftKey)) {
			e.preventDefault();
			if (ready) onsend();
		}
	}
</script>

<div
	class={[
		'surface-well focus-within:ring-ring/40 flex min-w-0 flex-1 items-end gap-1 rounded-3xl border py-1 pr-1 transition-colors focus-within:ring-2',
		leading ? 'gap-2 pl-1' : 'pl-4',
		tone === 'api' ? 'border-route-api' : tone === 'runner' ? 'border-route-runner' : 'focus-within:border-ring border-transparent'
	]}
	data-testid="chat-field"
>
	{@render leading?.()}
	<Textarea
		bind:value
		rows={1}
		{maxlength}
		class="field-sizing-content max-h-40 min-h-9 w-auto flex-1 resize-none rounded-none border-0 bg-transparent! px-0 py-2 shadow-none! hover:border-0 focus-visible:ring-0"
		{placeholder}
		aria-label={label}
		disabled={busy}
		data-testid={fieldTestid}
		{@attach (node: HTMLTextAreaElement) => {
			textarea = node;
		}}
		onkeydown={key}
		oninput={oncaret}
		onkeyup={oncaret}
		onclick={oncaret}
		onfocus={oncaret}
	/>
	{@render actions?.()}
	<Button type="submit" size="icon" class="hit-area rounded-full" aria-label={sendLabel} title={sendLabel} disabled={!ready} data-testid={sendTestid}>
		<SendHorizontal aria-hidden="true" />
	</Button>
</div>
