import type { BrainChange, OAuthGrant, Project, ProjectConnection, Role } from './api.js';
import type { ActionRequest, ForYouConfirmation } from './forYou.js';
import { de } from './i18n/de.js';
import { formatWhen } from './planning.js';

/** Localized label of an OAuth scope; unknown scopes are shown verbatim. */
export function scopeLabel(scope: string): string {
	const key = `scope.${scope}`;
	return key in de ? de[key as keyof typeof de] : scope;
}

// Order of OAuthController.scopes: rights read the same on every connection, whatever order the server stored them in.
const SCOPE_ORDER = ['projects:read', 'projects:write', 'tasks:read', 'tasks:write', 'comments:write', 'attachments:read', 'attachments:write', 'agents:read', 'labels:read', 'labels:write', 'filters:read', 'filters:write', 'sharing:read', 'sharing:write', 'teams:read', 'teams:write', 'account:read', 'account:write', 'admin:read', 'runs:read', 'runs:write', 'channels:read', 'channels:write'];
export function scopeLabels(scopes: string[]): string[] {
	const rank = (s: string) => (SCOPE_ORDER.includes(s) ? SCOPE_ORDER.indexOf(s) : SCOPE_ORDER.length);
	return [...scopes].sort((a, b) => rank(a) - rank(b)).map(scopeLabel);
}

/** Card 5DE65616 R5 K1: the names as the request writes them (ConnectionRequestService.rightsPhrase): quoted, because some contain commas. */
export function quoteList(labels: string[]): string {
	const names = labels.map((l) => `„${l}“`);
	return names.length > 1 ? `${names.slice(0, -1).join(', ')} und ${names[names.length - 1]}` : (names[0] ?? '');
}
export const scopeList = (scopes: string[]) => quoteList(scopeLabels(scopes));

/**
 * Card 5DE65616: revoked connections leave the main list. A replay one stays (it still offers a step), and so does one the
 * brain revoked: the person must see who ended it, when and why, and may restore it.
 */
export function splitRevoked(grants: OAuthGrant[]): { active: OAuthGrant[]; revoked: OAuthGrant[] } {
	const gone = (g: OAuthGrant) => g.revoked && g.revoked_reason !== 'replay' && g.revoked_reason !== 'brain';
	return { active: grants.filter((g) => !gone(g)), revoked: grants.filter(gone) };
}

/** Schemes a consent redirect must never navigate to, even if a client registered them. */
const FORBIDDEN_SCHEMES = new Set(['javascript:', 'data:', 'vbscript:', 'file:', 'blob:']);

/** Returns the URL when it is safe to navigate to after consent, otherwise null. */
export function safeRedirect(url: string): string | null {
	try {
		const parsed = new URL(url);
		return FORBIDDEN_SCHEMES.has(parsed.protocol) ? null : parsed.toString();
	} catch {
		return null;
	}
}

/** `host` of an http(s) redirect, or the whole scheme for app redirects; shown so users see where they return to. */
export function redirectTarget(url: string): string {
	try {
		const parsed = new URL(url);
		return parsed.host ? `${parsed.protocol}//${parsed.host}` : parsed.protocol;
	} catch {
		return url;
	}
}

/** Project names for the ids of a grant; ids the user can no longer see are reported separately. */
export function resolveGrantProjects(grant: OAuthGrant, projects: Project[]): { names: string[]; unknown: number } {
	const byID = new Map(projects.map((p) => [p.id, p.name]));
	const names: string[] = [];
	let unknown = 0;
	for (const id of grant.project_ids) {
		const name = byID.get(id);
		if (name === undefined) unknown++;
		else names.push(name);
	}
	return { names, unknown };
}

/** Active grants first (stable otherwise). */
export function sortGrants(grants: OAuthGrant[]): OAuthGrant[] {
	return [...grants].sort((a, b) => Number(a.revoked) - Number(b.revoked));
}

/** Label of a revoked connection; only the causes with a different consequence get their own wording (ADR 0036). */
export function revocationKey(grant: OAuthGrant): 'account.oauth.revoked' | 'account.oauth.revoked.replay' | 'account.oauth.revoked.superseded' {
	if (grant.revoked_reason === 'replay') return 'account.oauth.revoked.replay';
	if (grant.revoked_reason === 'superseded') return 'account.oauth.revoked.superseded';
	return 'account.oauth.revoked';
}

/** Whether a grant may be saved with an empty project list (only connections that may create projects). */
export function mayBeEmpty(grant: OAuthGrant): boolean {
	return grant.scopes.includes('projects:write');
}

/** Ids to send: the checked ones; ids the user cannot see any more are dropped (least privilege). */
export function nextGrantProjects(selected: Set<string>, projects: Project[]): string[] {
	return projects.filter((p) => selected.has(p.id)).map((p) => p.id);
}

export interface ConnectionAccess {
	grant: OAuthGrant;
	/** The connection may reach this project. */
	allowed: boolean;
}

/** Name shown for a connection: the name the person gave, else the registered client name, else a short id. */
export function connectionName(grant: OAuthGrant): string {
	return grant.name?.trim() || grant.client_name?.trim() || grant.client_id.slice(0, 8);
}

/** The caller's active connections with whether each reaches `projectID`; allowed ones first, then by name. */
export function connectionsForProject(grants: OAuthGrant[], projectID: string): ConnectionAccess[] {
	return grants
		.filter((g) => !g.revoked)
		.map((grant) => ({ grant, allowed: grant.project_ids.includes(projectID) }))
		.sort((a, b) => Number(b.allowed) - Number(a.allowed) || connectionName(a.grant).localeCompare(connectionName(b.grant), 'de'));
}

/** New project list of a connection after switching one project on or off (order kept, no duplicates). */
export function projectsWith(grant: OAuthGrant, projectID: string, allowed: boolean): string[] {
	const rest = grant.project_ids.filter((id) => id !== projectID);
	return allowed ? [...rest, projectID] : rest;
}

/** Switching `projectID` off would leave a connection without projects, which only projects:write connections may have. */
export function wouldLeaveEmpty(grant: OAuthGrant, projectID: string): boolean {
	return !mayBeEmpty(grant) && grant.project_ids.every((id) => id === projectID);
}

/** The viewer's own connections that reach `projectID`, shaped like the participants list (used when the viewer cannot list others'). */
export function connectionRows(grants: OAuthGrant[], projectID: string, role?: Role | null): ProjectConnection[] {
	return connectionsForProject(grants, projectID)
		.filter((c) => c.allowed)
		.map((c) => ({ grantID: c.grant.id, name: connectionName(c.grant), clientName: c.grant.client_name ?? null, ownerID: '', ownerName: null, isOwn: true, role: role ?? null, scopes: c.grant.scopes, lastUsedAt: c.grant.last_used_at ?? null }));
}

/** Card 5DE65616: ids of live connections whose name another live connection shares (case and spaces ignored). */
export function duplicateConnectionIDs(grants: OAuthGrant[]): Set<string> {
	const byName = new Map<string, string[]>();
	for (const g of grants) {
		if (g.revoked) continue;
		const key = connectionName(g).trim().replace(/\s+/g, ' ').toLowerCase();
		byName.set(key, [...(byName.get(key) ?? []), g.id]);
	}
	return new Set([...byName.values()].filter((ids) => ids.length > 1).flat());
}

/** Card 5DE65616: requests of the brain to sign a service in again (or anew) that wait for the person's tap. */
export function pendingConnectionRequests(requests: ActionRequest[]): ActionRequest[] {
	return requests.filter((r) => r.tool === 'connect_service' && r.state === 'pending');
}

/** The card item of a request (same shape as in the feed). */
export function asConfirmation(r: ActionRequest): ForYouConfirmation {
	return {
		id: r.id, tool: r.tool, summary: r.summary, impact: r.impact, agentLabel: r.agentLabel, createdAt: r.createdAt, expiresAt: r.expiresAt,
		confirmPath: `/v1/action-requests/${r.id}/confirm`, rejectPath: `/v1/action-requests/${r.id}/reject`
	};
}

const nameKey = (g: OAuthGrant) => connectionName(g).trim().replace(/\s+/g, ' ').toLowerCase();

/**
 * Round 3: creation date of a connection with seconds; two connections a setup script created one after the other often
 * differ only there.
 */
export function createdLabel(iso: string | null | undefined): string {
	if (!iso) return '';
	const d = new Date(iso);
	return Number.isNaN(d.getTime()) ? '' : new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'medium' }).format(d);
}

export interface DuplicateInfo {
	/** Live connections with this name. */
	count: number;
	/** This is the one to keep. */
	keep: boolean;
	keepID: string;
	/** Why the kept one wins: last used, else the newest created; `same` when nothing tells them apart. */
	reason: 'used' | 'newer' | 'same';
	/** The kept connection (for the reason line of the others). */
	kept: OAuthGrant;
}

const time = (iso: string | null | undefined) => (iso ? Date.parse(iso) || 0 : 0);

/**
 * Card 5DE65616 (acceptance round 2, finding 2): of each group of live duplicates one is kept: the last used one, else the
 * newest created one, else the larger id (so the same entry is kept on every load). The others are probably surplus.
 */
export function duplicateInfo(grants: OAuthGrant[]): Map<string, DuplicateInfo> {
	const groups = new Map<string, OAuthGrant[]>();
	for (const g of grants) {
		if (g.revoked) continue;
		groups.set(nameKey(g), [...(groups.get(nameKey(g)) ?? []), g]);
	}
	const out = new Map<string, DuplicateInfo>();
	for (const group of groups.values()) {
		if (group.length < 2) continue;
		const sorted = [...group].sort((a, b) => time(b.last_used_at) - time(a.last_used_at) || time(b.created_at) - time(a.created_at) || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0));
		const [kept, next] = sorted;
		const reason = time(kept.last_used_at) > time(next.last_used_at) ? 'used' : time(kept.created_at) > time(next.created_at) ? 'newer' : 'same';
		for (const g of group) out.set(g.id, { count: group.length, keep: g.id === kept.id, keepID: kept.id, reason, kept });
	}
	return out;
}

/** Round 3 nit 5: the reason line of a surplus duplicate; a never used one does not read „die andere wurde später genutzt“. */
export function surplusReasonKey(reason: DuplicateInfo['reason'], g: OAuthGrant): DuplicateInfo['reason'] | 'usedNever' {
	return reason === 'used' && !time(g.last_used_at) ? 'usedNever' : reason;
}

/** Ids of the connections that are probably surplus (every duplicate but the kept one). */
export function surplusConnectionIDs(grants: OAuthGrant[]): Set<string> {
	return new Set([...duplicateInfo(grants)].filter(([, d]) => !d.keep).map(([id]) => id));
}

export interface SignInNotice {
	key: 'account.oauth.signIn.waiting' | 'account.oauth.signIn.missed' | 'account.oauth.signIn.collected';
	tone: 'info' | 'warning' | 'success';
	/** Deadline of the service (waiting, missed). */
	until?: string;
	/** When the service collected its sign-in. */
	at?: string;
	/** When the person confirmed. */
	confirmed?: string;
}

/** Card 5DE65616: the line about a confirmed new sign-in the service has not collected (yet); null when nothing is open. */
export function signInNotice(g: OAuthGrant): SignInNotice | null {
	const s = g.sign_in;
	if (g.revoked || !s) return null;
	if (s.state === 'collected') return { key: 'account.oauth.signIn.collected', tone: 'success', at: s.at, confirmed: s.confirmed_at };
	return s.state === 'missed'
		? { key: 'account.oauth.signIn.missed', tone: 'warning', until: s.until, confirmed: s.confirmed_at }
		: { key: 'account.oauth.signIn.waiting', tone: 'info', until: s.until, confirmed: s.confirmed_at };
}

/** A deadline: only the time on the same day ("22:40"), else date and time; empty for an unreadable value. */
export function untilLabel(iso: string, now = new Date()): string {
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return '';
	const sameDay = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
	return sameDay ? new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit' }).format(d) : formatWhen(iso);
}

const lower = (id: string) => id.toLowerCase();

export interface BrainChangeView {
	/** Names of the projects that came with the change. */
	added: string[];
	removed: string[];
	/** New rights in German, in the fixed order. */
	scopes: string[];
	/** Projects of the change the person cannot see any more. */
	hidden: number;
}

/** Card 5DE65616: what the brain changed on a connection, in names instead of ids. */
export function brainChangeView(change: BrainChange, projects: Project[]): BrainChangeView {
	const byID = new Map(projects.map((p) => [lower(p.id), p.name]));
	let hidden = 0;
	const names = (ids: string[]) =>
		ids.flatMap((id) => {
			const name = byID.get(lower(id));
			if (name === undefined) hidden++;
			return name === undefined ? [] : [name];
		});
	const added = names(change.added_project_ids);
	const removed = names(change.removed_project_ids);
	return { added, removed, scopes: scopeLabels(change.added_scopes), hidden };
}

/** The project line of a connection; projects that came with the brain's latest change are marked new (not only by colour). */
export function grantProjectEntries(g: OAuthGrant, projects: Project[]): { entries: { id: string; name: string; isNew: boolean }[]; unknown: number } {
	const byID = new Map(projects.map((p) => [lower(p.id), p.name]));
	const fresh = new Set((g.brain_change?.added_project_ids ?? []).map(lower));
	const entries: { id: string; name: string; isNew: boolean }[] = [];
	let unknown = 0;
	for (const id of g.project_ids) {
		const name = byID.get(lower(id));
		if (name === undefined) unknown++;
		else entries.push({ id, name, isNew: fresh.has(lower(id)) });
	}
	return { entries, unknown };
}

/** Card 5DE65616: the request section reads "decided" once none of its requests waits any more. */
export function requestSection(requests: ActionRequest[], decided: Record<string, ActionRequest>): 'waiting' | 'decided' {
	return requests.some((r) => !decided[r.id]) ? 'waiting' : 'decided';
}
