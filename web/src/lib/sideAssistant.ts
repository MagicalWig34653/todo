import type { RunnerDevice, AssistantAdminOverview, AssistantApiReason, AssistantChatAction, AssistantChatMessage, AssistantChatStatus, AssistantConversationSummary, AssistantRouteName, AssistantSendBody, AssistantSource } from './api.js';
import type { AdminUser } from './adminSettings.js';
import { chatTime } from './chat.js';
import { clockTime } from './clockTime.js';
import { parseRefs } from './chatRefs.js';
import { t } from './i18n/index.js';

/**
 * Assistant in the sidebar (concept 10.4, 10.12; spec 10b): pure rules and wording, the components only render them.
 * The server decides access and builds the prompt; nothing here replaces a check.
 */
export const MAX_TEXT = 4000;
export const textTooLong = (text: string): boolean => text.length > MAX_TEXT;

// ---- context ("Bezieht sich auf") ---------------------------------------------------------------------------------------
export type AssistantContext =
	| { kind: 'none' }
	| { kind: 'project'; projectID: string; label: string }
	| { kind: 'task'; id: string; projectID: string | null; label: string };

/** What the current view gives the assistant: the open card wins over the open project. */
export function deriveContext(input: { project: { id: string; name: string } | null; card: { id: string; title: string; projectID?: string | null } | null }): AssistantContext {
	if (input.card) return { kind: 'task', id: input.card.id, projectID: input.card.projectID ?? input.project?.id ?? null, label: input.card.title };
	if (input.project) return { kind: 'project', projectID: input.project.id, label: input.project.name };
	return { kind: 'none' };
}
/** Same view, same key: a context the person detached stays detached until the view changes. */
export const contextKey = (c: AssistantContext): string => (c.kind === 'none' ? 'none' : c.kind === 'project' ? `project:${c.projectID}` : `task:${c.id}`);
export function contextLine(c: AssistantContext): string | null {
	if (c.kind === 'none') return null;
	return t(c.kind === 'project' ? 'assistantChat.context.project' : 'assistantChat.context.task', { name: c.label });
}
/** Context of the request: the view plus the cards linked with `#` in the text (other than the open card itself). */
export function contextPayload(c: AssistantContext, text: string): { projectID?: string; taskID?: string; linkedTaskIDs?: string[] } | undefined {
	const own = c.kind === 'task' ? c.id.toLowerCase() : null;
	const linked: string[] = [];
	for (const s of parseRefs(text)) {
		if (s.kind === 'card' && s.id.toLowerCase() !== own && !linked.some((x) => x.toLowerCase() === s.id.toLowerCase())) linked.push(s.id);
	}
	const out: { projectID?: string; taskID?: string; linkedTaskIDs?: string[] } = {};
	if (c.kind === 'project') out.projectID = c.projectID;
	if (c.kind === 'task') {
		if (c.projectID) out.projectID = c.projectID;
		out.taskID = c.id;
	}
	if (linked.length > 0) out.linkedTaskIDs = linked;
	return Object.keys(out).length > 0 ? out : undefined;
}

export function sendBody(input: { text: string; conversationID: string | null; clientUUID: string; context: AssistantContext; route?: AssistantRouteName }): AssistantSendBody {
	const text = input.text.trim();
	const context = contextPayload(input.context, text);
	return { text, ...(input.conversationID ? { conversationID: input.conversationID } : {}), clientUUID: input.clientUUID, ...(input.route ? { route: input.route } : {}), ...(context ? { context } : {}) };
}

// ---- panel state ------------------------------------------------------------------------------------------------------
export type PanelView = 'loading' | 'blocked' | 'ready';
export const panelView = (s: AssistantChatStatus | null): PanelView => (s === null ? 'loading' : s.available ? 'ready' : 'blocked');
/** "Bei Lino anfragen" -> "Angefragt · Lino wurde benachrichtigt"; none when the server says nobody can be asked. */
export function requestStep(s: AssistantChatStatus, justAsked: boolean): 'ask' | 'asked' | 'declined' | 'none' {
	if (s.declined) return 'declined';
	if (justAsked || s.requested) return 'asked';
	return s.canAskLino ? 'ask' : 'none';
}
/** Why none of the own paired devices answers, from the device list; null without an own paired device. Only meaningful while
 * the server says `paired: false`. A switched-off device wins, otherwise the one seen last (a watcher device never beats). */
export function runnerGap(devices: RunnerDevice[]): { name: string; disabled: boolean } | null {
	const own = devices.filter((d) => d.paired && !d.revokedAt);
	const off = own.find((d) => d.disabledCapabilities?.includes('assistent'));
	const seen = (d: RunnerDevice) => (d.lastSeenAt ? Date.parse(d.lastSeenAt) : 0);
	const pick = off ?? [...own].sort((x, y) => seen(y) - seen(x))[0];
	return pick ? { name: pick.label, disabled: !!off } : null;
}
// ---- who answers: API or own runner (card 152C59C9) ---------------------------------------------------------------------
export const routeOf = (s: AssistantChatStatus): AssistantRouteName => s.route ?? 'runner';
const routeName = (route: AssistantRouteName | undefined) => route ?? 'runner';
export const routeLabel = (route: AssistantRouteName | undefined): string => t(`assistantChat.route.label.${routeName(route)}`);
const reasonText = (reason: AssistantApiReason) => t(`assistantChat.route.reason.${reason}`);
const dollars = (value: number) => value.toLocaleString('de-DE', { maximumFractionDigits: 2 });
/** What the API has cost this month and the limit; null when the server does not tell (no right, no key, older server). */
const budget = (s: AssistantChatStatus) =>
	typeof s.api?.spentUSD === 'number' && typeof s.api.limitUSD === 'number' ? { spent: dollars(s.api.spentUSD), limit: dollars(s.api.limitUSD) } : null;
export function apiUsage(s: AssistantChatStatus): string | null {
	const money = budget(s);
	return money && s.api?.reason !== 'limit_reached' ? t('assistantChat.route.usage', money) : null;
}
/** Why the API cannot answer right now; null = usable. */
export function apiReason(s: AssistantChatStatus): string | null {
	const reason = s.api?.reason;
	if (!reason) return null;
	const money = reason === 'limit_reached' ? budget(s) : null;
	return money ? t('assistantChat.route.limitReached', money) : reasonText(reason);
}
/** A waiting runner question can be asked over the API right now, on the person's tap only. */
export const canAskOverApi = (s: AssistantChatStatus): boolean => !!s.api && !s.api.reason;
/** The monthly limit is counted per calendar month in UTC. */
const nextMonth = (now: Date) =>
	new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', timeZone: 'UTC' });
/** Why the runner does not answer right away; a question still waits for it. */
export function runnerReason(s: AssistantChatStatus): string | null {
	if (!s.paired) return t(s.gap ? (s.gap.disabled ? 'assistantChat.route.reason.disabled' : 'assistantChat.route.reason.unfit') : 'assistantChat.route.reason.unpaired');
	return s.runner === 'offline' ? t('assistantChat.route.reason.offline') : null;
}
/** Only an unusable API blocks sending: a runner question waits, and nothing is ever switched silently. */
export const sendBlocked = (s: AssistantChatStatus): boolean => routeOf(s) === 'api' && !!s.api?.reason;
/** `settings` = label of the way to the Claude API settings, only for administrators who can change something there. */
export type FieldNotice = { kind: 'apiBlocked'; title: string; body: string; settings: string | null } | { kind: 'nobody'; title: string; body: string };
function apiBlocked(reason: AssistantApiReason, isAdmin: boolean, now: Date): FieldNotice {
	const notice = (body: string, settings: string | null = null) =>
		({ kind: 'apiBlocked' as const, title: reasonText(reason), body, settings: isAdmin ? settings : null });
	if (reason === 'limit_reached')
		return notice(t(isAdmin ? 'assistantChat.route.limitBodyAdmin' : 'assistantChat.route.limitBody', { date: nextMonth(now) }), t('assistantChat.route.changeLimit'));
	if (reason === 'no_account_right')
		return notice(t(isAdmin ? 'assistantChat.route.noRightBodyAdmin' : 'assistantChat.route.noRightBody'), t('assistantChat.route.grantAccount'));
	return notice(t('assistantChat.route.blockedBody'), reason === 'project_not_released' ? t('assistantChat.route.openRelease') : null);
}
/** The box above the field while no question is open. */
export function fieldNotice(s: AssistantChatStatus, isAdmin = false, now = new Date()): FieldNotice | null {
	const api = apiReason(s);
	if (routeOf(s) === 'api') return api ? apiBlocked(s.api!.reason!, isAdmin, now) : null;
	const runner = runnerReason(s);
	if (!api || !runner) return null;
	return { kind: 'nobody', title: t('assistantChat.route.nobody.title'), body: t('assistantChat.route.nobody.body', { api, runner }) };
}
/** An open question hides the box only while its own notice already says it: a running answer, a limit, or the runner way. */
export function noticeAtField(s: AssistantChatStatus, open: AssistantChatMessage | null, isAdmin = false, now = new Date()): FieldNotice | null {
	const said = open ? messageNotice(open)?.kind : null;
	if (open && (routeOf(s) !== 'api' || said === 'working' || said === 'limit')) return null;
	return fieldNotice(s, isAdmin, now);
}
/** The line and the placeholder follow the same truth as the box above them (`waiting` = the open question waits for the runner). */
const runnerAway = (s: AssistantChatStatus, waiting: boolean) => waiting || s.runner === 'offline';
export function composerHint(s: AssistantChatStatus, waiting: boolean): string {
	if (routeOf(s) === 'api') return t(sendBlocked(s) ? 'assistantChat.hint.apiBlocked' : 'assistantChat.hint.api');
	return t(!runnerAway(s, waiting) ? 'assistantChat.hint.online'
		: s.paired ? 'assistantChat.hint.offline'
		: s.gap ? (s.gap.disabled ? 'assistantChat.hint.disabled' : 'assistantChat.hint.unfit')
		: 'assistantChat.hint.unpaired');
}
export const composerPlaceholder = (waiting: boolean, blocked = false): string =>
	t(blocked ? 'assistantChat.placeholderBlocked' : waiting ? 'assistantChat.placeholderWaiting' : 'assistantChat.placeholder');
/** Box under a waiting question: runner away, or no runner for this account at all. A notification is only named when it can arrive. */
export function runnerBox(s: AssistantChatStatus, isAdmin: boolean): { title: string; body: string } {
	const unpaired = !s.paired;
	const gap = unpaired ? s.gap : null;
	const kind = gap ? (gap.disabled ? 'disabled' : 'unfit') : null;
	const title = kind ? t(`assistantChat.${kind}.title`, { name: gap!.name }) : t(unpaired ? 'assistantChat.unpaired.title' : 'assistantChat.runnerOffline.title');
	const body = kind
		? `${t('assistantChat.saved')} ${t(`assistantChat.${kind}.body`, { name: gap!.name })}`
		: t(unpaired ? (isAdmin ? 'assistantChat.unpaired.bodyAdmin' : 'assistantChat.unpaired.body') : 'assistantChat.runnerOffline.body');
	return { title, body: s.notify ? `${body} ${t('assistantChat.notifyThen')}` : body };
}

// ---- an open question -------------------------------------------------------------------------------------------------
export type MessageNotice = { kind: 'working'; text: string } | { kind: 'runnerOffline' } | { kind: 'limit'; time: string } | { kind: 'failed'; runner?: boolean } | { kind: 'apiFailed'; title: string };
const isQuestion = (m: AssistantChatMessage) => m.role === 'user';
/** The box under a question that has no answer yet; null for answers and answered questions. */
export function messageNotice(m: AssistantChatMessage): MessageNotice | null {
	if (!isQuestion(m)) return null;
	if (m.route === 'api') {
		// An API question never waits for a Mac: every open state is "being answered".
		if (m.state === 'sent' || m.state === 'waiting' || m.state === 'answering') return { kind: 'working', text: m.progress?.trim() || t('assistantChat.route.writing') };
		if (m.state === 'failed') {
			const code = m.error === 'api_limit' || m.error === 'api_unavailable' ? m.error : 'api_error';
			return { kind: 'apiFailed', title: t(`assistantChat.route.failed.${code}`) };
		}
		return null;
	}
	if (m.state === 'sent' || m.state === 'answering') return { kind: 'working', text: m.progress?.trim() || t('assistantChat.working') };
	if (m.state === 'waiting') return m.waitReason === 'limit' ? { kind: 'limit', time: clockTime(m.retryAt) } : { kind: 'runnerOffline' };
	if (m.state === 'failed') return m.error === 'runner_failed' ? { kind: 'failed', runner: true } : { kind: 'failed' };
	return null;
}
export const limitText = (time: string): string =>
	[t('assistantChat.limit.title'), t('assistantChat.limit.body'), time ? t('assistantChat.limit.from', { time }) : '', t('assistantChat.limit.saved')].filter(Boolean).join(' ');
/** Withdrawing (and "Abbrechen") is for the own question while it waits or is being answered. */
export const canWithdraw = (m: AssistantChatMessage): boolean => isQuestion(m) && (m.state === 'waiting' || m.state === 'answering');
/** The server answers later: the conversation reloads every few seconds while a question is open. */
export const needsPolling = (messages: readonly AssistantChatMessage[]): boolean => messages.some((m) => isQuestion(m) && ['sent', 'waiting', 'answering'].includes(m.state));
/** The last message if it is a question without an answer (the one that carries the notice), else null. */
export function pendingQuestion(messages: readonly AssistantChatMessage[]): AssistantChatMessage | null {
	const last = messages.at(-1);
	return last && isQuestion(last) && last.state !== 'answered' ? last : null;
}
/** Screen-reader line for answers that appeared since `known`; null for the first load or nothing new. */
export function announceAnswers(known: readonly AssistantChatMessage[] | null, next: readonly AssistantChatMessage[]): string | null {
	if (!known) return null;
	const seen = new Set(known.map((m) => m.id));
	return next.some((m) => m.role === 'assistant' && !seen.has(m.id)) ? t('assistantChat.announce.answer') : null;
}

// ---- comment and order to the brain (chat 10c) ------------------------------------------------------------------------
/** The words of the proposal card in each of its states. */
export function actionView(a: AssistantChatAction): { title: string; wording: string; where: string; sendLabel: string; target: { card: string; project: string } | null } {
	const kind = a.kind === 'brain_order' ? ('order' as const) : ('comment' as const);
	const names = { card: a.taskTitle };
	const sendLabel = t(`assistantChat.action.${kind}.send`);
	const wording = kind === 'order' ? a.text : `„${a.text}“`;
	// While it is open the card stands on its own line, big enough to notice a wrong one.
	const target = a.state === 'proposed' ? { card: a.taskTitle, project: a.projectName ? t('assistantChat.context.project', { name: a.projectName }) : '' } : null;
	const view = (title: string, where: string) => ({ title, wording, where, sendLabel, target });
	if (a.state === 'sent') return view(t(`assistantChat.action.${kind}.sent`), t(`assistantChat.action.${kind}.sentWhere`, names));
	if (a.state === 'discarded') return view(t('assistantChat.action.discarded'), t('assistantChat.action.discardedWhere'));
	if (a.state === 'withdrawn') return view(t('assistantChat.action.withdrawn'), t(`assistantChat.action.${kind}.withdrawn`, names));
	if (!a.canSend) return view(t(`assistantChat.action.${kind}.noRight`), '');
	return view(t(`assistantChat.action.${kind}.proposed`), t(`assistantChat.action.${kind}.where`));
}

// ---- empty conversation ---------------------------------------------------------------------------------------------
/** Three questions to tap; they follow the view the assistant is looking at. */
export function suggestions(c: AssistantContext): string[] {
	if (c.kind === 'task') return [t('assistantChat.suggest.summaryCard'), t('assistantChat.suggest.open'), t('assistantChat.suggest.today')];
	if (c.kind === 'project') return [t('assistantChat.suggest.today'), t('assistantChat.suggest.summaryProject', { name: c.label }), t('assistantChat.suggest.overdue')];
	return [t('assistantChat.suggest.today'), t('assistantChat.suggest.overdue'), t('assistantChat.suggest.week')];
}

// ---- sources, earlier conversations -----------------------------------------------------------------------------------
const shortDate = (value: string | null | undefined): string => {
	const m = value ? /^(\d{4})-(\d{2})-(\d{2})/.exec(value) : null;
	return m ? `${Number(m[3])}.${Number(m[2])}.` : '';
};
export function sourceLabel(s: Pick<AssistantSource, 'kind' | 'title' | 'date'> & Partial<AssistantSource>): string {
	if (s.kind === 'task') return `# ${s.title}`;
	const date = shortDate(s.date);
	return date ? t('assistantChat.sourceProjectChatDate', { date }) : t('assistantChat.sourceProjectChat');
}
export function conversationLine(c: AssistantConversationSummary, now = new Date()): string {
	const label = c.context.label?.trim();
	const where = c.context.kind === 'none' || !label ? t('assistantChat.history.allProjects') : t(c.context.kind === 'task' ? 'assistantChat.context.task' : 'assistantChat.context.project', { name: label });
	const count = c.messageCount === 1 ? t('assistantChat.history.messageOne') : t('assistantChat.history.messageMany', { count: c.messageCount });
	return [chatTime(c.updatedAt, now), where, count].filter(Boolean).join(' · ');
}

// ---- administration ---------------------------------------------------------------------------------------------------
/** Accounts that can still be entered: active and not in the list yet. */
export function grantableUsers(users: readonly AdminUser[], accounts: AssistantAdminOverview['accounts']): AdminUser[] {
	const has = new Set(accounts.map((a) => a.userID.toLowerCase()));
	return users
		.filter((u) => !has.has(u.id.toLowerCase()) && (u.status ?? 'active') === 'active')
		.sort((a, b) => a.displayName.localeCompare(b.displayName, 'de'));
}
