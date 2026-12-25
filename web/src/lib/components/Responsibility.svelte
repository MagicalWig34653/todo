<script lang="ts">
	import { LockNote } from '#lib/components/ui/lock-note/index.js';
	import { whoSentence } from '#lib/lockSentences.js';
	import { can } from '#lib/access.js';
	import { roleOf } from '#lib/access.js';
	import { api } from '#lib/api.js';
	import { directory } from '#lib/assignees.svelte.js';
	import { candidatesFor, mayDecideReview, mayHandOverQuestion, mayHandOverReview } from '#lib/assignment.js';
	import { auth } from '#lib/auth.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import { attempt } from '#lib/notice.svelte.js';
	import { settle } from '#lib/settle.svelte.js';
	import { workspace } from '#lib/workspace.svelte.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Select } from '#lib/components/ui/select/index.js';

	/**
	 * One line of a question or review: "Für <Name>" (or "Entscheidet: <Name>" when somebody else has to decide a named
	 * review) and "Weitergeben" with the list of assignable people. Nothing to show and nothing to do = no line.
	 */
	interface Props {
		kind: 'question' | 'review';
		id: string;
		projectID?: string | null;
		/** The person stored on the question or review (`reviewerID` of a review). */
		assigneeID?: string | null;
		assigneeName?: string | null;
		/** Belongs to a local runner job: cannot be handed over. */
		runner?: boolean;
		onchanged?: () => void | Promise<void>;
		/**
		 * Settle key of the card in a personal list ("Für mich"): handed to another person, the card leaves at once like an
		 * answered one instead of waiting for the reload (card 82DC34E0). Lists that keep the entry (overview) pass nothing.
		 */
		leaveKey?: string;
	}
	let { kind, id, projectID, assigneeID: stored, assigneeName: storedName, runner = false, onchanged, leaveKey }: Props = $props();

	/**
	 * The person just chosen, shown until the list delivers it: a reload that started before the handover would otherwise
	 * bring back the old name for a few seconds (card 82DC34E0). Dropped on refusal or after 20 s (somebody else may differ).
	 */
	let chosen = $state<{ id: string | null } | null>(null);
	let chosenTimer: ReturnType<typeof setTimeout> | undefined;
	$effect(() => {
		if (chosen && stored === chosen.id) chosen = null;
	});
	$effect(() => () => clearTimeout(chosenTimer));
	const assigneeID = $derived(chosen ? chosen.id : stored);
	const assigneeName = $derived(chosen ? null : storedName);

	const project = $derived(workspace.projects.find((p) => p.id === projectID));
	const role = $derived(project ? roleOf(project) : 'read');
	const others = $derived(kind === 'review' && !mayDecideReview(assigneeID, auth.user?.id, role));
	const allowed = $derived(
		directory.supported && !!project && (kind === 'question' ? mayHandOverQuestion(role, runner) : mayHandOverReview({ reviewerID: assigneeID, meID: auth.user?.id, role, runner }))
	);
	/** Too low a role to hand anything over: said here, also when nobody is responsible yet (B5). */
	const barred = $derived(!runner && directory.supported && !!project && !can(role, 'addTask'));
	const people = $derived(candidatesFor(directory.people(projectID), kind).filter((p) => p.userID !== assigneeID));
	const name = $derived(assigneeID ? directory.label(projectID, assigneeID, assigneeName) : null);

	let open = $state(false);
	let busy = $state(false);

	// Also when only "Weitergeben" is offered: that finds out early whether the server knows responsibility at all.
	$effect(() => {
		if (allowed || (assigneeID && !assigneeName)) void directory.load(projectID);
	});

	function toggle() {
		open = !open;
		if (open) void directory.load(projectID, true);
	}
	async function handOver(value: string) {
		if (!value || busy) return;
		busy = true;
		const target = value === 'none' ? null : value;
		const send = async () => {
			chosen = { id: target };
			clearTimeout(chosenTimer);
			chosenTimer = setTimeout(() => (chosen = null), 20_000);
			const ok = await attempt(() => (kind === 'question' ? api.setQuestionAssignee(id, target) : api.setReviewAssignee(id, target)));
			if (!ok) chosen = null;
			return ok;
		};
		const leaves = leaveKey && target && target !== auth.user?.id ? leaveKey : null;
		if (leaves) await settle.run(leaves, t('settle.handedOver', { name: directory.label(projectID, target!, null) ?? '' }), send);
		else await send();
		busy = false;
		open = false;
		// Also after a refusal: show the real state.
		await onchanged?.();
		if (leaves) settle.release(leaves);
	}
</script>

{#if name || allowed || barred}
	<div class="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs" data-testid="handover">
		{#if name}
			<span class={['min-w-0 [overflow-wrap:anywhere]', others ? 'font-medium' : 'text-muted-foreground']} data-testid="handover-line">{t(others ? 'assign.decides' : 'assign.for', { name })}</span>
		{/if}
		{#if barred && project}<LockNote class="basis-full" testid="handover-lock" sentence={whoSentence('lock.handover', project)} />{/if}
		{#if allowed}
			<Button type="button" variant="ghost" size="sm" class={[kind !== 'question' && 'text-ui-accent-ink', '-mx-2 h-auto min-h-8 max-w-full px-2 py-1 text-left text-xs whitespace-normal'].filter(Boolean).join(' ')} aria-expanded={open} onclick={toggle}>{t('assign.handover')}</Button>
			{#if open}
				<Select class="max-w-full min-w-40 [&_select]:h-8 [&_select]:text-xs" aria-label={t('assign.handoverTo')} disabled={busy} value="" onchange={(e) => handOver(e.currentTarget.value)}>
					<option value="" disabled>{t('assign.choose')}</option>
					{#if assigneeID}<option value="none">{t('assign.nobody')}</option>{/if}
					{#each people as p (p.userID)}<option value={p.userID}>{p.displayName}</option>{/each}
				</Select>
			{/if}
		{/if}
	</div>
{/if}
