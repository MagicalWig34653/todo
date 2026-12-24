<script lang="ts">
	import { avatarHue, initialsOf } from '#lib/access.js';
	import { avatars } from '#lib/avatars.svelte.js';
	import AvatarPicture from './AvatarPicture.svelte';
	import { cn } from '#lib/utils.js';
	import UsersIcon from '@lucide/svelte/icons/users';

	/** Round badge of a person: the profile picture, else initials with a stable colour per name; teams show a group icon. Decorative: the name is always written next to it. */
	let {
		name,
		userID = undefined,
		team = false,
		size = 'md',
		class: className
	}: { name: string; userID?: string | null; team?: boolean; size?: 'sm' | 'md' | 'lg'; class?: string } = $props();
	const picture = $derived(team ? null : avatars.url(userID));
</script>

<span
	class={cn(
		'ring-background relative inline-flex shrink-0 overflow-hidden items-center justify-center rounded-full font-semibold text-white ring-2 select-none',
		size === 'sm' ? 'size-6 text-[11px]' : size === 'lg' ? 'size-[5.5rem] text-[26px]' : 'size-8 text-xs',
		className
	)}
	style:background-color="hsl({avatarHue(name)} 42% 38%)"
	aria-hidden="true"
	data-testid="avatar"
>
	{#if team}<UsersIcon class={size === 'sm' ? 'size-3' : 'size-4'} aria-hidden="true" />{:else}{initialsOf(name)}{/if}
	{#if picture}<AvatarPicture src={picture} />{/if}
</span>
