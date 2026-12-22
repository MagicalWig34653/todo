// Small marks on chat messages (card 8727B0D2): a pure receipt is a reaction, not a reply.
export type ReactionKind = 'received' | 'forwarded' | 'working' | 'done';
export type Reaction = {
	kind: ReactionKind;
	actorKind: 'person' | 'agent' | 'server';
	/** Set for people (id of the user); lets the PWA tell your own reaction. */
	actorID?: string | null;
	actorName?: string | null;
	note?: string | null;
	createdAt?: string | null;
};
export const REACTION_KINDS: ReactionKind[] = ['received', 'forwarded', 'working', 'done'];
/** What a person may put on a message themselves; "forwarded" needs a recipient and is for agents and the server. */
export const PERSON_REACTIONS: ReactionKind[] = ['received', 'working', 'done'];
export type ReactionGroup = { kind: ReactionKind; items: Reaction[] };

export function reactionGroups(list: Reaction[] | null | undefined): ReactionGroup[] {
	return REACTION_KINDS.map((kind) => ({ kind, items: (list ?? []).filter((r) => r.kind === kind) })).filter((g) => g.items.length > 0);
}

type Translate = (key: any, params?: any) => string;

function who(r: Reaction, t: Translate): string {
	if (r.actorKind === 'server') return t('reactions.by.server');
	return r.actorName?.trim() || t(r.actorKind === 'agent' ? 'reactions.by.agent' : 'reactions.by.person');
}

/** "Weitergegeben an Brain (Server)", "Erledigt (Agent): Commit abc". */
export function reactionTitle(g: ReactionGroup, t: Translate): string {
	const people = [...new Set(g.items.map((r) => who(r, t)))].join(', ');
	if (g.kind === 'forwarded') {
		const to = g.items.map((r) => r.note?.trim()).find(Boolean);
		return `${t(to ? 'reactions.forwarded.to' : 'reactions.forwarded', { to: to ?? '' })} (${people})`;
	}
	const note = g.items.map((r) => r.note?.trim()).find(Boolean);
	return `${t(`reactions.${g.kind}`)} (${people})${note ? `: ${note}` : ''}`;
}
