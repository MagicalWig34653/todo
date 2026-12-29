import type { DecisionStackPage } from './decisionStack.js';
import type { AuthenticationPayload, CreationOptionsJSON, RegistrationPayload, RequestOptionsJSON } from './webauthn.js';
import type { Reaction, ReactionKind } from './reactions.js';
import type { ChannelMessagePage } from './brainChannel.js';
import type { PhoneConversation, PhoneFocus, PhoneSettings } from './phoneCall.js';
import type { ActionRequest, ForYouPage } from './forYou.js';
import type { Decision, DecisionResult } from './deletionBundles.js';
import type { ReviewVariant } from './reviewVariants.js';
import type { BrainAuditItem, BrainMandate } from './brainMandate.js';
import type { PipelineStepName, PlanDecisionInput, RetryInput, TaskPipeline } from './pipeline.js';
import { noteSending, noteWrite, withoutHandled } from './handled.js';
import type { PipelineSettings, SettingsPatch } from './pipelineSettings.js';
import type { ContinueInput, StartInput } from './pipelineExecution.js';
import type { UpdateWebhook, WebhookDelivery, WebhookSettings } from './webhook.js';
import type { DeployCompareResult, DeployDiffResult, DeployGitHubInfo, DeployPullRequestResult, DeployPhpStormResult, DeployPlan, DeployPartialUpload, DeployPlanResult, DeployTarget, DeployTargetWrite, DeployTestResult } from './deploy.js';
import type {
	GitHubAssignment,
	GitHubConnectMode,
	GitHubConnection,
	GitHubOverview,
	GitHubRepositoryList,
	GitHubSetupAnswer
} from './github.js';
import type { AssistantStatus } from './assistantUsage.js';
import type { SettingsUpdate, UsageDays, UsageSettings, UsageSummary } from './usage.js';
import { selectionBody, type ProjectGroup, type Selection, type SelectionChange, type SelectionDTO, type SelectionPreview } from './projectGroups.js';
import type { TimelineResponse, TimelineUnscheduled } from './timeline.js';

export interface Capabilities {
	passkey: boolean;
	password: boolean;
	bootstrapOpen: boolean;
}
export interface User {
	id: string;
	displayName: string;
	isAdmin: boolean;
	username: string | null;
}
export interface Session {
	token: string;
	expiresAt: string;
	user: User;
}
export type AgentStartRule = 'owner' | 'manage' | 'edit';
export interface Project {
	id: string;
	parentID: string | null;
	name: string;
	version: number;
	/** contracts/openapi.yaml + project-state.yaml (ADR 0012); all optional because older servers omit them. */
	description?: string;
	/** `#RRGGBB`, uppercase; absent = derive a stable colour from the id. */
	color?: string;
	createdAt?: string;
	/** The viewer's own order among visible siblings; absent until the viewer reordered. */
	position?: number;
	isFavorite?: boolean;
	favoritePosition?: number;
	/** The viewer's effective role, ownership and the owner (contracts/openapi.yaml, sharing.yaml); older servers omit them. */
	role?: Role;
	isOwner?: boolean;
	/** Who may start agents here and whether the viewer may (card 4F2C1AE5). */
	agentStart?: AgentStartRule;
	canStartAgent?: boolean;
	ownerType?: PrincipalType;
	ownerID?: string;
	ownerName?: string;
}
export type TaskStatus = 'open' | 'in_progress' | 'in_review' | 'done';
/** Compact planning data that `GET /tasks` attaches to every list entry. */
export interface TaskPlanningSummary {
	dueAt?: string | null;
	plannedAt?: string | null;
	priority: number;
	position: number;
	hasRecurrence: boolean;
	reminderCount: number;
}
/** ADR 0046: the channel of a write. `mcp` = an agent connection; absent on older data. */
export type Channel = 'app' | 'web' | 'mcp';
export interface Task {
	createdVia?: Channel | null;
	/** Connection name and id, only for `mcp`. */
	createdViaName?: string | null;
	createdViaConnectionID?: string | null;
	createdAt?: string | null;
	updatedAt?: string | null;
	id: string;
	projectID: string;
	title: string;
	description: string;
	status: TaskStatus;
	version: number;
	/** Board column of the project (`null`/missing = no column) and 0-based position inside it. */
	columnID?: string | null;
	boardPosition?: number;
	/** Responsible person (contracts/assignments.yaml); absent when nobody is. */
	assigneeID?: string | null;
	/** Display name of that person; only in some responses (card context, "Für mich") and absent on older servers. */
	assigneeName?: string | null;
	/** Agent connection the card is handed to (card D784060E) and its name; absent when none. */
	assigneeConnectionID?: string | null;
	assigneeConnectionName?: string | null;
	/** Only present in task lists. */
	planning?: TaskPlanningSummary;
	/** Only with `listTasks(projectID, true)`: names of the caller's own labels. */
	labels?: string[];
}
/** contracts/project-columns.yaml */
export interface ProjectColumn {
	id: string;
	projectID: string;
	name: string;
	color?: string | null;
	isDone: boolean;
	position: number;
	version: number;
}
export interface BoardColumn {
	/** `null` for the virtual status columns of a project without own columns. */
	id: string | null;
	key?: TaskStatus | null;
	name: string;
	color?: string | null;
	isDone: boolean;
	position: number;
	version?: number | null;
	tasks: Task[];
	/** With `doneLimit`: all finished cards of the column, also those not sent. */
	doneTotal?: number | null;
}
export interface BoardResponse {
	projectID: string;
	mode: 'status' | 'columns';
	columns: BoardColumn[];
	unassigned: Task[];
	unassignedDoneTotal?: number | null;
}
export type ProjectMode = 'classic' | 'management';
/** contracts/project-state.yaml */
export interface ProjectPrefs {
	projectID: string;
	view: 'list' | 'board';
	sort: 'manual' | 'title' | 'due' | 'priority';
	grouping: 'none' | 'column' | 'priority' | 'due';
	showCompleted: boolean;
	/** Per-account project view; absent on servers older than contracts/project-state 1.1 (treated as management). */
	mode?: ProjectMode;
	modeSource?: 'user' | 'default';
	isFavorite?: boolean;
	favoritePosition?: number;
	/** 0 while nothing was stored (the other fields are then defaults). */
	revision: number;
	updatedAt?: string;
}
export type ProjectPrefsChange = Partial<Pick<ProjectPrefs, 'view' | 'sort' | 'grouping' | 'showCompleted' | 'mode'>>;
export interface ProjectComment {
	id: string;
	projectID: string;
	authorID: string;
	authorName?: string | null;
	body: string;
	version: number;
	createdAt?: string;
}
/** Chat of a project (contracts/chat.yaml, card 1E22D7E9). Thread key: `project` or `task:<taskID>`. */
export interface ChatMessagePreview {
	authorName?: string | null;
	/** `person` or `agent`. */
	authorKind?: string | null;
	body: string;
	createdAt: string;
}
export interface ChatThread {
	key: string;
	kind: 'project' | 'card';
	taskID?: string | null;
	/** Project name for the project chat, else the card title. */
	title: string;
	lastMessage?: ChatMessagePreview | null;
	/** Foreign messages after the read state; own ones do not count. */
	unread: number;
	openQuestions: number;
	/** An open question is addressed to the person (or to nobody). */
	openQuestionForMe: boolean;
	/** False = "nur mitlesen". */
	canWrite: boolean;
}
export interface ChatThreads {
	projectID: string;
	role: Role;
	canWriteProjectChat: boolean;
	canWriteCards: boolean;
	unreadTotal: number;
	/** The role the person asked for and nobody granted yet. */
	roleRequest?: 'comment' | 'edit' | null;
	/** Number of people who can read the project (all of them read the project chat). */
	readerCount?: number;
	threads: ChatThread[];
}
export type ChatRoleAsk = 'comment' | 'edit';

/** Assistant in the sidebar (spec 10b, concept 10.4–10.12): answers come from the own or a released runner. Not the Claude API of `assistantUsage.ts`. */
export type AssistantRouteName = 'runner' | 'api';
export type AssistantApiReason = 'no_account_right' | 'no_key' | 'limit_reached' | 'project_not_released';
export interface AssistantChatStatus {
	available: boolean;
	runner: 'online' | 'offline';
	requested: boolean;
	canAskLino: boolean;
	declined: boolean;
	/** A runner answers this account at all (own or released), reachable or not. */
	paired: boolean;
	/** A notification about the answer can reach this account. */
	notify: boolean;
	/** Stored choice who answers; missing = runner. */
	route?: AssistantRouteName;
	/** Whether the API can answer the asked project; `reason` null = usable. */
	api?: { reason: AssistantApiReason | null; spentUSD?: number | null; limitUSD?: number | null };
	/** Client side only (not sent by the server): an own device is paired but cannot answer. */
	gap?: { name: string; disabled: boolean } | null;
}
export interface AssistantSource {
	kind: 'task' | 'project';
	id: string;
	title: string;
	projectID?: string | null;
	date?: string | null;
}
/** `state` is the state of a question; answers are always `answered`. */
export interface AssistantChatMessage {
	id: string;
	conversationID: string;
	role: 'user' | 'assistant';
	route?: AssistantRouteName;
	text: string;
	createdAt: string;
	state: 'sent' | 'waiting' | 'answering' | 'answered' | 'failed';
	waitReason?: 'runner_offline' | 'limit' | null;
	retryAt?: string | null;
	progress?: string | null;
	error?: 'connection' | 'runner_failed' | 'api_error' | 'api_limit' | 'api_unavailable' | null;
	sources?: AssistantSource[] | null;
	/** An answer that proposes a comment or an order to the brain (chat 10c); nothing goes out before the person's tap. */
	action?: AssistantChatAction | null;
}
export interface AssistantChatAction {
	kind: 'comment' | 'brain_order';
	state: 'proposed' | 'sent' | 'discarded' | 'withdrawn';
	text: string;
	taskID: string;
	taskTitle: string;
	projectID?: string | null;
	projectName?: string | null;
	canSend: boolean;
}
export interface AssistantConversationContext {
	kind: 'project' | 'task' | 'none';
	id?: string | null;
	label?: string | null;
}
export interface AssistantConversationSummary {
	id: string;
	title: string;
	createdAt: string;
	updatedAt: string;
	messageCount: number;
	context: AssistantConversationContext;
}
export interface AssistantConversationDetail {
	conversation: AssistantConversationSummary;
	messages: AssistantChatMessage[];
}
export interface AssistantSendBody {
	conversationID?: string;
	text: string;
	clientUUID: string;
	route?: AssistantRouteName;
	context?: { projectID?: string; taskID?: string; linkedTaskIDs?: string[] };
}
export interface AssistantAdminOverview {
	accounts: { userID: string; name: string }[];
	requests: { id: string; userID: string; name: string; createdAt: string }[];
	/** Own runners that can answer the assistant; `shared` = released for every account of the list. */
	runners: { deviceID: string; name: string; online: boolean; shared: boolean }[];
}

/** An open role request the caller may answer ("Für dich"). */
export interface RoleAsk {
	projectID: string;
	projectName: string;
	userID: string;
	userName: string;
	role: ChatRoleAsk;
	createdAt?: string | null;
}
export type NotifyKey = 'reminders' | 'agent_questions' | 'agent_reviews' | 'assignments' | 'comments' | 'mentions' | 'project_chat';
export type NotifyMode = 'all' | 'mine' | 'muted' | 'custom';
export interface NotifyChoice {
	mode: NotifyMode;
	categories: Record<NotifyKey, boolean>;
	agentComments: boolean;
}
/** Notification choice of one project: `own` is the person's own, `effective` what applies (own, else the nearest inherited); null = account setting. */
export interface ProjectNotify {
	projectID: string;
	name: string;
	parentID: string | null;
	own: NotifyChoice | null;
	effective: NotifyChoice | null;
	/** Only set when `effective` is inherited. */
	inheritedFrom: { projectID: string; name: string } | null;
}
export interface ProjectNotifyBody {
	mode: NotifyMode;
	categories?: Partial<Record<NotifyKey, boolean>>;
	agentComments?: boolean;
}
export interface ChatForYouEntry {
	projectID: string;
	projectName: string;
	key: string;
	taskID?: string | null;
	title: string;
	unread: number;
	reason: 'mention' | 'reply';
	lastMessage?: ChatMessagePreview | null;
}
export interface ChatUnread {
	total: number;
	projects: { projectID: string; unread: number }[];
	forYou: ChatForYouEntry[];
}
export interface FeedItem {
	id: string;
	source: 'task' | 'project';
	projectID: string;
	projectName: string;
	taskID?: string | null;
	taskTitle?: string | null;
	sequence: number;
	actorType: 'Person' | 'Integration' | 'Run';
	actorID: string;
	actorName?: string | null;
	kind: string;
	subjectID?: string | null;
	via?: Channel | null;
	viaName?: string | null;
	viaConnectionID?: string | null;
	createdAt?: string | null;
}
export interface FeedPage {
	items: FeedItem[];
	nextCursor?: string | null;
}
export interface RunnerBinding {
	id: string;
	projectID: string;
	deviceID: string;
	repositoryKey: string;
	label: string;
}
export interface RunnerDevice {
	id: string;
	label: string;
	paired: boolean;
	revokedAt?: string | null;
	activeRunCount: number;
	bindings: RunnerBinding[];
	/** What the runner on that Mac reports (`sprache`, `assistent`) and what is switched off for the device. */
	capabilities?: string[];
	disabledCapabilities?: string[];
	lastSeenAt?: string | null;
}
export type JobState =
	| 'queued'
	| 'claimed'
	| 'running'
	| 'waiting_for_answer'
	| 'awaiting_review'
	| 'succeeded'
	| 'failed'
	| 'cancelled';
export interface AgentJob {
	id: string;
	taskID: string;
	projectID: string;
	/** Account that started it. */
	requestedBy: string;
	bindingID: string;
	mode: 'clarify' | 'implement';
	state: JobState;
	progress: string;
	/** Only on jobs of a pipeline execution. */
	pipelineExecutionID?: string | null;
}
export interface JobListItem {
	job: AgentJob;
	taskTitle: string;
	projectName: string;
	createdAt?: string | null;
}
export interface JobDetail {
	job: AgentJob;
	events: { id?: string; kind: string; detail: string; createdAt?: string | null }[];
}
export interface JobPage {
	items: JobListItem[];
	nextCursor?: string | null;
}
export interface Pairing {
	deviceID: string;
	code: string;
	expiresAt: string;
}
export interface DirectoryUser {
	id: string;
	displayName: string;
}
export interface Milestone {
	id: string;
	projectID: string;
	title: string;
	dueAt?: string | null;
}
export interface MilestoneWithTasks {
	milestone: Milestone;
	tasks: Task[];
}

/** contracts/planning-ext.yaml: GET /planning/dependencies */
export interface TaskGraphData {
	edges: { taskID: string; prerequisiteID: string }[];
	tasks: {
		taskID: string;
		kind: 'task' | 'feature';
		parentTaskID?: string | null;
		createdAt?: string | null;
		updatedAt?: string | null;
		claimedLabel?: string | null;
		/** Only with `details=true`. */
		title?: string;
		status?: TaskStatus;
		projectID?: string;
		dueAt?: string | null;
		/** Only with `details=true`, only for tasks with builds: grouped by build id, newest first. */
		builds?: { buildID: string; label?: string | null; platform?: string | null; count: number; createdAt?: string | null }[];
	}[];
	/** Only with `details=true`: milestones of the project with their visible members. */
	milestones?: { id: string; title: string; dueAt?: string | null; tasks: { taskID: string; status: TaskStatus }[] }[];
}

export type Role = 'read' | 'comment' | 'edit' | 'manage';
export type PrincipalType = 'person' | 'team';
export interface Team {
	id: string;
	name: string;
	founderID: string;
}
export interface TeamMembership {
	id: string;
	teamID: string;
	userID: string;
	isAdmin: boolean;
	accepted: boolean;
	/** Only in the invitation list. */
	teamName?: string | null;
	/** Only in the member list. */
	displayName?: string | null;
}
export interface ProjectGrant {
	id: string;
	projectID: string;
	principalType: PrincipalType;
	principalID: string;
	role: Role;
	/** Display name of the person or name of the team. */
	principalName?: string | null;
	/** Passed down by a parent project; its ID and name are missing when the viewer cannot open it. */
	inherited?: boolean | null;
	inheritedFromID?: string | null;
	inheritedFromName?: string | null;
}
export interface EffectiveVisibility {
	projectID: string;
	role?: Role;
	canTransferOwnership: boolean;
	canDelete: boolean;
	canManageTeam: boolean;
	canStartAgent: boolean;
	agentStart?: AgentStartRule;
	inherits: boolean;
	userID: string;
}

export interface Recurrence {
	frequency: 'daily' | 'weekly' | 'monthly';
	interval: number;
	timeZone: string;
	until?: string | null;
	/** ISO weekdays 1 = Monday .. 7 = Sunday; only for `weekly`, not empty, unique (contracts, optional). */
	weekdays?: number[];
	/** `due` (default, from the due date) or `completion` (from the day the card is completed). */
	basis?: 'due' | 'completion';
	/** Day of the month 1..31, only for `monthly`; shorter months use their last day. */
	monthDay?: number;
}
export interface PlanningData {
	dueAt?: string | null;
	plannedAt?: string | null;
	priority: number;
	recurrence?: Recurrence | null;
	reminders: string[];
}
export interface PlanningTask extends PlanningData {
	task: Task;
	position: number;
	/** contracts/planning-ext.yaml 1.1.0 */
	plannedMinutes?: number | null;
	plannedAllDay?: boolean;
	/** contracts/planning-ext.yaml 1.2.0: one-time permission for the guard; set via `PUT /tasks/{id}/auto-start` only. */
	autoStart?: boolean;
	autoStartedAt?: string | null;
}
/** `PATCH /v1/tasks/{id}/schedule`: only sent keys change, null clears (planning-ext 1.1.0). */
export interface ScheduleUpdate {
	version: number;
	plannedAt?: string | null;
	plannedMinutes?: number | null;
	plannedAllDay?: boolean;
	/** contracts/planning-ext.yaml 1.4.0: first day of the timeline bar (`YYYY-MM-DD`). */
	startOn?: string | null;
}
export type ScheduleConflict = 'after_due' | 'prerequisite_later' | 'prerequisite_open' | 'repository_overlap';
export interface ScheduleEntry {
	taskID: string;
	projectID: string;
	title: string;
	status: TaskStatus;
	version: number;
	plannedAt?: string | null;
	plannedMinutes?: number | null;
	plannedAllDay: boolean;
	dueAt?: string | null;
	blocked: boolean;
	canEdit: boolean;
	autoStart: boolean;
	autoStartedAt?: string | null;
	jobState?: string | null;
	repositoryKey?: string | null;
	conflicts: ScheduleConflict[];
}
export interface ScheduleResponse {
	from: string;
	to: string;
	truncated: boolean;
	items: ScheduleEntry[];
}

export interface Label {
	id: string;
	name: string;
	version: number;
}
export interface Criteria {
	q?: string;
	projectID?: string;
	labelID?: string;
	status?: TaskStatus;
	/** `me`, `none`, an account id or the name under which an agent claimed the card. */
	assignee?: string;
	milestoneID?: string;
	due?: 'overdue' | 'today' | 'week' | 'none';
}
export interface SavedFilter {
	id: string;
	name: string;
	criteria: Criteria;
	version: number;
}
export interface SearchHit {
	kind: 'project' | 'task';
	id: string;
	project: Project;
	task?: Task;
}
export interface Page<T> {
	items: T[];
	nextCursor?: string | null;
}

export interface Comment {
	id: string;
	taskID: string;
	authorID: string;
	authorName?: string | null;
	body: string;
	version: number;
	/** Set when the message belongs to the chat of a question or a review; both unset = chat of the task. */
	questionID?: string | null;
	reviewID?: string | null;
	/** Messages written through MCP or by the runner are `agent`; old rows may lack the field (= person). */
	authorKind?: 'person' | 'agent';
	authorLabel?: string | null;
	createdAt?: string | null;
	/** What the server's Claude API connection did with a person's message (ADR 0049): answered, or left for the brain. */
	assistantState?: 'pending' | 'answered' | 'brain' | null;
	/** `attachment` = announces an upload (see `attachments`). */
	kind?: string | null;
	attachments?: { id: string; filename: string; mediaType: string; size: number }[] | null;
	/** Small marks on the message (card 8727B0D2); absent when there are none. */
	reactions?: Reaction[] | null;
}
/** Which chat of a task: its own (`task`), or the chat of one question or review. */
export type CommentThread = { questionID: string } | { reviewID: string } | 'task';
export interface Criterion {
	id: string;
	taskID: string;
	text: string;
	completed: boolean;
	version: number;
}
export interface Activity {
	id: string;
	sequence: number;
	actorType: 'Person' | 'Integration' | 'Run';
	actorID: string;
	actorName?: string | null;
	kind: string;
	subjectID?: string | null;
	via?: Channel | null;
	viaName?: string | null;
	viaConnectionID?: string | null;
	createdAt?: string | null;
}

/** Live view of a card (contracts/live-session.yaml, ADR 0031): compact events reported by the working agent. */
export interface LiveSession {
	id: string;
	name: string;
	model?: string | null;
	actorType: 'person' | 'integration' | 'run';
	actorLabel?: string | null;
	status: 'active' | 'ended';
	currentStep?: string | null;
	startedAt: string;
	lastSeenAt: string;
	endedAt?: string | null;
	/** Active but silent for more than 15 minutes (display hint only). */
	stale: boolean;
}
export interface LiveEvent {
	id: string;
	sessionID: string;
	sessionName?: string | null;
	kind: 'step' | 'tool' | 'note' | 'question' | 'progress' | (string & {});
	text: string;
	clientUUID?: string | null;
	createdAt: string;
}
export interface LiveTask {
	taskID: string;
	serverTime: string;
	sessions: LiveSession[];
	items: LiveEvent[];
	nextCursor?: string | null;
}

export type AttachmentRole = 'reference' | 'progress' | 'result';
export interface Attachment {
	id: string;
	taskID: string;
	filename: string;
	role: AttachmentRole;
	mediaType: string;
	size: number;
	checksum: string;
	status: 'complete';
	/** Upload time (attachments 1.3.0); absent on rows from before the column existed. */
	createdAt?: string | null;
	/** Set when someone marked the file superseded (attachments 1.3.0); null = valid. */
	supersededAt?: string | null;
}
export interface UploadCapability {
	attachmentID: string;
	uploadURL: string;
	token: string;
	expiresAt: string;
}

export interface Passkey {
	id: string;
	name: string;
	createdAt?: string;
	revokedAt?: string;
}
export interface Preferences {
	version: 1 | 2;
	/** Start page widgets in order; left out by writers that only change the appearance. */
	dashboard?: { widgets: { id: string; visible: boolean; size: string }[] } | null;
	/** What the device rail shows; left out by writers that do not change it. */
	rail?: { gauge: 'day' | 'agents' | 'load' };
	appearance: {
		colorScheme: 'system' | 'light' | 'cream' | 'dark';
		accent: string;
		accentCustomHex?: string | null;
		glow: string;
	};
	/** Server-assigned; 0 while nothing was stored. */
	revision?: number;
	updatedAt?: string | null;
}

export interface SessionInfo {
	id: string;
	createdAt?: string;
	expiresAt: string;
	current: boolean;
}
/** contracts/push.yaml */
export interface PushDevice {
	id: string;
	platform: 'ios' | 'macos';
	environment: 'sandbox' | 'production';
	bundleId: string;
	appVersion?: string | null;
	locale?: string | null;
	createdAt?: string | null;
	lastSeenAt: string;
}
export interface PushPrefs {
	categories: Record<string, boolean>;
	showContent: boolean;
	badge: boolean;
}
export interface PushTestDeviceResult {
	id: string;
	platform: string;
	environment: string;
	result: 'sent' | 'failed' | 'revoked';
	detail?: string | null;
}
export interface PushTestResult {
	devices: PushTestDeviceResult[];
	sent: number;
}
/** contracts/mail.yaml */
export interface EmailStatus {
	email?: string | null;
	verifiedAt?: string | null;
	pending?: string | null;
	pendingExpiresAt?: string | null;
	mailEnabled: boolean;
	lastMail?: { kind: string; state: 'pending' | 'sent' | 'failed' | 'skipped' | 'expired'; error?: string | null; at?: string | null } | null;
}
export interface IssuedRecovery extends RecoveryToken {
	/** Only present when the mail was requested: `queued`, `no_verified_email` or `mail_disabled`. */
	mail?: 'queued' | 'no_verified_email' | 'mail_disabled';
}

export interface RecoveryToken {
	token: string;
	expiresAt: string;
}
/** Response of `GET /oauth/authorize` (contracts/oauth-mcp.yaml): what the client asks for. */
export interface ConsentRequest {
	consent_token: string;
	client_name: string;

	client_id: string;
	redirect_uri: string;
	scopes: string[];
	projects: Project[];
	/** Suggested connection name (the client name); absent on older servers. */
	default_name?: string;
}
export interface OAuthGrant {
	id: string;
	client_id: string;
	/** Name given at registration; empty when unknown. */
	client_name?: string;
	scopes: string[];
	project_ids: string[];
	revoked: boolean;
	/** ADR 0036: `person`, `replay`, `superseded`, `account_locked` or `brain` (card 5DE65616); null/absent when unknown or not revoked. */
	revoked_reason?: string | null;
	/** Card 5DE65616: when the connection was revoked; null/absent while it is alive or on older servers. */
	revoked_at?: string | null;
	/** Card 5DE65616: who revoked it in the brain's name, when and with which quote (only `revoked_reason` `brain`). */
	brain_revocation?: BrainRevocation | null;
	/** Card 5DE65616: a confirmed new sign-in the service has not collected yet (`waiting`) or missed (`missed`); the old one keeps working. */
	sign_in?: { state: 'waiting' | 'missed' | 'collected'; until?: string; at?: string; confirmed_at?: string } | null;
	/** Card 5DE65616: when the connection was created (older ones: when their client was registered); absent on older servers. */
	created_at?: string | null;
	/** Card 5DE65616: the latest change by the brain in the last 7 days that was not undone. */
	brain_change?: BrainChange | null;
	/** Name of the connection (default: client name); absent on older servers. */
	name?: string;
	/** Last MCP request, ISO date; null/absent when never used. */
	last_used_at?: string | null;
	/** ADR 0037: the rule (groups, "all except"); null/absent = only `explicit_project_ids`. `project_ids` is what the connection reaches now. */
	selection?: SelectionDTO | null;
	/** ADR 0037: the explicitly chosen projects (absent on older servers: then `project_ids`). */
	explicit_project_ids?: string[];
}
/** `brain_revocation` of a grant (card 5DE65616); `audit_id` is the protocol entry an undo posts to. */
export interface BrainRevocation {
	audit_id: string;
	at: string;
	quote: string;
	by_name: string;
	undoable: boolean;
	/** End of the time to restore (round 3); absent on older servers. */
	undo_until?: string;
}
/** `brain_change` of a grant (card 5DE65616). */
export interface BrainChange {
	audit_id: string;
	kind: 'connection.renewed' | 'connection.created' | 'connection.project_added' | 'connection.project_removed';
	at: string;
	quote: string;
	added_project_ids: string[];
	removed_project_ids: string[];
	/** Card BBD9F607: projects whose sub-projects, later ones too, came with this change; absent on older servers. */
	subtree_project_ids?: string[];
	added_scopes: string[];
	undoable: boolean;
	/** End of the time to undo (round 3); absent on older servers. */
	undo_until?: string;
}
/** The connection a review card is handed to; all a person with the role "edit" learns about it. */
export interface HandoverConnection {
	grantID: string;
	name: string;
}

/** A connection as a participant of a project (`GET /v1/projects/{id}/connections`); its role is the owner's role. */
export interface ProjectConnection {
	grantID: string;
	name: string;
	clientName?: string | null;
	ownerID: string;
	ownerName?: string | null;
	isOwn: boolean;
	role?: Role | null;
	/** Empty for somebody else's connection unless the viewer manages the project. */
	scopes: string[];
	lastUsedAt?: string | null;
}
export interface RegistrationBegin {
	challengeID: string;
	options: CreationOptionsJSON;
}

/** A deleted card that can still be restored. */
export interface TrashEntry {
	id: string;
	title: string;
	projectID: string;
	projectName: string;
	deletedAt: string;
	/** From this moment on the card is removed for good. */
	purgeAt: string;
}

/** Error from the backend; `reason` is the machine-readable code (e.g. `version_conflict`). */
/** contracts/command-center.yaml (ADR 0014). Dates are ISO strings. */
export type LaneKey = 'running' | 'question' | 'review' | 'ready' | 'blocked' | 'done';
export type ActorType = 'Person' | 'Integration' | 'Run';
export interface Progress {
	percent: number;
	source: 'status' | 'subtasks' | 'criteria' | 'agent' | 'none';
	subtasksDone: number;
	subtasksTotal: number;
	criteriaDone: number;
	criteriaTotal: number;
}
export interface QuestionBrief {
	id: string;
	prompt: string;
	options: string[];
	blocking: boolean;
	/** Security alarm (additive; absent on older servers). */
	alarm?: boolean;
	askedByType: ActorType;
	askedByLabel?: string | null;
	createdAt?: string | null;
	assigneeID?: string | null;
	assigneeName?: string | null;
	/** Set for a question of a local runner job: it cannot be handed over. */
	agentQuestionID?: string | null;
}
export interface ReviewBrief {
	id: string;
	summary: string;
	requestedByType: ActorType;
	requestedByLabel?: string | null;
	reviewerID?: string | null;
	assigneeName?: string | null;
	agentJobID?: string | null;
	createdAt?: string | null;
	/** The attachments to look at (command-center 1.15.0); absent = none named. */
	attachmentIDs?: string[] | null;
	/** 2 to 4 offered variants (contract command-center 1.8.0); absent = a plain review. Read it through `variantsOf`. */
	variants?: ReviewVariant[] | null;
}
export type BuildStatus = 'building' | 'succeeded' | 'failed';
export interface BuildArtifact {
	id: string;
	attachmentID: string;
	taskID: string;
	buildID: string;
	label?: string | null;
	platform?: string | null;
	filename: string;
	mediaType: string;
	size: number;
	/** Reported by register_build (additive, contract session-status 1.2.0); absent if never reported. */
	status?: BuildStatus | null;
	commit?: string | null;
	/** Authenticated image endpoint (cookie), images only. */
	previewURL: string;
	createdAt?: string | null;
}
export interface CardAgent {
	claimedLabel?: string | null;
	claimedAt?: string | null;
	jobID?: string | null;
	jobState?: string | null;
	jobProgress?: string | null;
	runID?: string | null;
	checkpointNextStep?: string | null;
}
export interface CardUpdate {
	kind: 'note' | 'checkpoint' | 'job_progress';
	text: string;
	at?: string | null;
	actorLabel?: string | null;
}
export interface SubtaskBrief {
	id: string;
	title: string;
	status: TaskStatus;
	lane: string;
	progressPercent: number;
}
export interface CommandCard {
	task: { id: string; title: string; status: TaskStatus; version: number; columnID?: string | null; columnName?: string | null; createdAt?: string | null; updatedAt?: string | null; createdVia?: Channel | null; createdViaName?: string | null };
	project: { id: string; name: string; color?: string | null; parentID?: string | null };
	kind: 'task' | 'feature';
	isFeature: boolean;
	parentTaskID?: string | null;
	lane: LaneKey;
	progress: Progress;
	agent?: CardAgent | null;
	openQuestionCount: number;
	questions: QuestionBrief[];
	pendingReview?: ReviewBrief | null;
	blockedReason?: string | null;
	blockedBy: string[];
	latestUpdate?: CardUpdate | null;
	builds: BuildArtifact[];
	buildCount: number;
	nextDue?: string | null;
	priority: number;
	subtasks: SubtaskBrief[];
	/** The plan of the card waits for approval (pipeline stage 2); absent otherwise. */
	planWaiting?: boolean;
}
export interface CommandLane {
	key: LaneKey;
	title: string;
	count: number;
	truncated: boolean;
	cards: CommandCard[];
}
export interface WaitingDeploy {
	/** `ref` is only the caller's claim, not read from GitHub. */
	refClaimed?: boolean;
	planID: string;
	targetID: string;
	targetName: string;
	stage: string;
	kind: string;
	projectID: string;
	projectName: string;
	ref?: string | null;
	commitTitle?: string | null;
	upload: number;
	delete: number;
	blocked: boolean;
	note?: string | null;
	requestedAt?: string | null;
	requestedBy?: string | null;
	ownProposal: boolean;
	expiresAt: string;
	cards: { taskID: string; title: string }[];
}

export interface CommandSummary {
	dashboard?: DashboardSummary | null;
	running: number;
	question: number;
	review: number;
	ready: number;
	blocked: number;
	done: number;
	backlog: number;
	openQuestions: number;
	pendingReviews: number;
	features: number;
	activeAgents: number;
	/** Projects whose repository sync is stale (ADR 0018); absent on older servers. */
	staleProjects?: number;
	/** Pending confirmation requests of agents (backend ADR 0026); absent on older servers. */
	pendingConfirmations?: number;
	/** Connections that asked for a project outside their grant (open notices); absent on older servers. */
	pendingAccessRequests?: number;
	/** Open role requests of people in projects this account manages; absent on older servers. */
	pendingRoleRequests?: number;
	/** Open requests for the assistant; only administrators get a number. */
	pendingAssistantRequests?: number;
	/** Plans waiting for approval (pipeline stage 2); absent on older servers. */
	plansWaiting?: number;
	/** Like the counters above, but only what concerns this account (own and not assigned); absent on older servers. */
	concerningQuestions?: number;
	concerningReviews?: number;
	concerningPlans?: number;
	/** concerningQuestions/-Reviews per project, `blocking` = blocking questions among them (card 24F7DABC); absent on older servers. */
	concerningByProject?: { projectID: string; questions: number; reviews: number; blocking: number }[];
	/** Deploy plans that wait for this person's approval (card 6F74579B); only with the deploy right, absent on older servers. */
	waitingDeploys?: WaitingDeploy[];
}
/** contracts/project-sync.yaml */
export type SyncState = 'fresh' | 'stale' | 'never';
export interface SyncBrief {
	state: SyncState;
	lastSyncedAt?: string | null;
	daysSince?: number | null;
}
export interface ProjectSyncEntry {
	projectID: string;
	name: string;
	sync: SyncBrief;
}
export interface ProjectSync extends SyncBrief {
	bound: boolean;
	repository?: string | null;
	lastSyncedBy?: string | null;
	staleAfterDays: number;
	repoRef?: string | null;
	lastSummary?: string | null;
	/** All repository bindings, oldest first (contract 1.1.0); absent on older servers. */
	bindings?: ProjectBinding[];
}
/** One repository binding: the same fields as the flat overview, without nested `bindings`. */
export type ProjectBinding = Omit<ProjectSync, 'bindings'>;
export interface UpdateItem {
	id: string;
	taskID: string;
	taskTitle: string;
	projectID: string;
	projectName: string;
	/** Activity kind such as `progress.posted`, `question.asked`, `review.requested`. */
	kind: string;
	actorType: ActorType;
	actorID: string;
	actorName?: string | null;
	subjectID?: string | null;
	text?: string | null;
	createdAt?: string | null;
}
export interface BuildGroup {
	buildID: string;
	label?: string | null;
	platform?: string | null;
	taskIDs: string[];
	createdAt?: string | null;
	items: BuildArtifact[];
}
/** Situation lights reported by the watcher on the Mac (contracts/system-status.yaml). Known fields are typed loosely on purpose. */
export interface SystemStatusItem {
	source: string;
	label?: string | null;
	reportedAt: string;
	status: Record<string, unknown>;
}
export interface SystemStatusResponse {
	items: SystemStatusItem[];
	/** Server clock; the age of a report is computed against it. */
	now: string;
	/** Account switch "Automatische Starts erlauben" (default false). */
	autoStartAllowed?: boolean;
}
export interface CommandCenter {
	generatedAt: string;
	scope: 'account' | 'project';
	projectID?: string | null;
	view: 'kanban' | 'list';
	summary: CommandSummary;
	lanes?: CommandLane[] | null;
	items?: CommandCard[] | null;
	total?: number | null;
	updates: UpdateItem[];
	builds: BuildGroup[];
	projects?: ProjectSyncEntry[] | null;
}
export interface CommandCenterParams {
	scope: 'account' | 'project';
	projectID?: string;
	view?: 'kanban' | 'list';
	includeSubprojects?: boolean;
	lane?: string;
	kind?: 'task' | 'feature';
	hasQuestion?: boolean;
	sort?: 'attention' | 'updated' | 'due' | 'progress' | 'title';
	includeSubtasks?: boolean;
	laneLimit?: number;
	updatesLimit?: number;
	limit?: number;
	offset?: number;
	/** Adds `summary.dashboard` (start page numbers); days follow `timeZone`. */
	dashboard?: boolean;
	timeZone?: string;
}
export interface DashboardTask { taskID: string; title: string; projectID: string; projectName: string; dueAt?: string | null; overdue: boolean; inProgress: boolean }
export interface DashboardProject { projectID: string; name: string; done: number; total: number; onSchedule: boolean; stale: boolean; daysLate?: number }
export interface DashboardMilestone { milestoneID: string; projectID: string; projectName: string; title: string; dueAt: string; done: number; total: number; daysLeft: number }
export interface DashboardSummary {
	open: number;
	inProgress: number;
	done: number;
	overdue: number;
	nextOpen: DashboardTask[];
	projects: DashboardProject[];
	dueThisWeek: { total: number; tasks: DashboardTask[] };
	nextMilestone?: DashboardMilestone | null;
	/** Finished tasks per day, oldest first, today last; absent on older servers. */
	donePerDay?: number[];
	/** Per entry of `donePerDay`: finished after the due date. */
	latePerDay?: number[];
	/** Open tasks due on each coming day, tomorrow first. */
	plannedPerDay?: number[];
}
export interface Question {
	id: string;
	taskID: string;
	taskTitle?: string | null;
	projectID?: string | null;
	projectName?: string | null;
	askedByType: ActorType;
	askedByID?: string;
	askedByLabel?: string | null;
	askedByName?: string | null;
	prompt: string;
	options: string[];
	blocking: boolean;
	alarm?: boolean;
	state: 'open' | 'answered' | 'withdrawn';
	answer?: string | null;
	answeredAt?: string | null;
	createdAt?: string | null;
	agentQuestionID?: string | null;
	assigneeID?: string | null;
	assigneeName?: string | null;
	version: number;
}
export interface Review {
	id: string;
	taskID: string;
	taskTitle?: string | null;
	projectID?: string | null;
	projectName?: string | null;
	state: 'pending' | 'accepted' | 'changes_requested' | 'withdrawn';
	requestedByType: ActorType;
	requestedByLabel?: string | null;
	reviewerID?: string | null;
	assigneeName?: string | null;
	/** Set for a review of a local runner job: it cannot be handed over. */
	agentJobID?: string | null;
	summary: string;
	decidedAt?: string | null;
	decisionNote?: string | null;
	createdAt?: string | null;
	version: number;
	/** End of the undo window after a person's decision; absent when not undoable. */
	undoUntil?: string | null;
	/** Derived by the server in lists: a comment of the agent "brain" hangs on this review. */
	brainRecommended?: boolean;
	/** The attachments to look at (command-center 1.15.0); absent = none named. */
	attachmentIDs?: string[] | null;
	/** 2 to 4 offered variants (contract command-center 1.8.0); absent = a plain review. Read it through `variantsOf`. */
	variants?: ReviewVariant[] | null;
	/** The variant chosen with the acceptance; reset by undo. */
	chosenVariantID?: string | null;
}
export interface AgentBrief {
	projectID: string;
	text: string;
	/** 0 = never written. */
	version: number;
	updatedAt?: string | null;
}
export interface ProgressNote {
	id: string;
	taskID: string;
	actorType: ActorType;
	actorLabel?: string | null;
	note: string;
	percent?: number | null;
	createdAt?: string | null;
}
export interface TaskContext {
	task: Task;
	projectID: string;
	workflow: { kind: string; isFeature: boolean; parentTaskID?: string | null; blockedReason?: string | null; claimedLabel?: string | null; claimedAt?: string | null };
	progress: Progress;
	progressNotes: ProgressNote[];
	subtasks: Task[];
	questions: Question[];
	review?: Review | null;
	builds: BuildArtifact[];
}
/** contracts/assignments.yaml: a person who can be made responsible in a project. */
export interface Assignee {
	userID: string;
	displayName: string;
	assignableTo: ('task' | 'question' | 'review')[];
	isMe: boolean;
}
export interface ForMe {
	generatedAt: string;
	tasks: Task[];
	questions: Question[];
	reviews: Review[];
	truncated: boolean;
}
export interface ProjectStructure {
	project: { id: string; name: string };
	brief: AgentBrief;
	columnMode: 'columns' | 'status';
	template: { name: string; complete: boolean; missingRoles: string[] };
}

export class ApiError extends Error {
	constructor(
		readonly status: number,
		readonly reason?: string,
		/** Plain sentence of a refusal (403): what is missing, why, who can change it. */
		readonly sentence?: string
	) {
		super(reason ?? `HTTP ${status}`);
	}
	get isConflict() {
		return this.status === 409 && this.reason === 'version_conflict';
	}
	get isRevisionConflict() {
		return this.status === 409 && this.reason === 'revision_conflict';
	}
	get isUnauthorized() {
		return this.status === 401;
	}
}

/** Day borders of the due criterion follow the device. */
const localTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** Builds `?a=b&...` from defined, non-empty values only; returns '' when nothing is set. */
export function query(params: Record<string, string | number | null | undefined>): string {
	const parts = Object.entries(params)
		.filter(([, v]) => v !== undefined && v !== null && v !== '')
		.map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`);
	return parts.length ? `?${parts.join('&')}` : '';
}

/** contracts/session-status.yaml: `GET /v1/overview/now`, what is happening now per readable project. */
export interface OverviewRunningTask {
	taskID: string;
	title: string;
	worker?: string | null;
	lastProgress?: { note: string; at: string } | null;
	ageSeconds: number;
	/** Optional, additive; shown as a progress bar only when the server sends it. */
	percent?: number | null;
}
export interface OverviewSession { sessionName: string; activity: string; updatedAt: string; ageSeconds: number; orphaned: boolean }
export interface OverviewJob { jobID: string; taskID: string; state: string; mode: string; progress: string }
/** `id`: the build artifact (one screenshot), unique per entry; absent from servers before session-status 1.5.0. `buildID` repeats across screenshots of one build. */
export interface OverviewBuild { id?: string; taskID: string; buildID: string; label?: string | null; platform?: string | null; commit?: string | null; status?: BuildStatus | null; createdAt: string }
export interface OverviewOpenItem { id: string; taskID: string; taskTitle: string; text: string; createdAt: string; alarm?: boolean }
/** label, platform and status only for build.added / build.status_changed (contract session-status 1.3.0). */
export interface OverviewEvent { taskID: string; taskTitle: string; kind: string; actorType: string; createdAt: string; label?: string | null; platform?: string | null; status?: BuildStatus | null }
export interface OverviewProject {
	projectID: string;
	projectName: string;
	lastActivityAt: string;
	runningTasks: OverviewRunningTask[];
	sessions: OverviewSession[];
	agentJobs: OverviewJob[];
	builds: OverviewBuild[];
	openQuestions: OverviewOpenItem[];
	pendingReviews: OverviewOpenItem[];
	recentActivity: OverviewEvent[];
}
/** Block "Jetzt" over all readable projects (contract session-status 1.4.0, field `now`). */
export interface NowActive {
	kind: 'task' | 'session';
	projectID: string;
	projectName: string;
	/** Only for kind task. */
	taskID?: string;
	/** Card title (task) or session name (session). */
	title: string;
	/** One sentence: last progress note (task) or activity (session); may be empty. */
	text: string;
	worker?: string | null;
	/** Only for tasks: start of the claim, otherwise the last change of the card. */
	since?: string;
	lastSignAt: string;
	ageSeconds: number;
	dueAt?: string;
	percent?: number | null;
}
export interface NowWaiting { kind: 'question' | 'review'; id: string; projectID: string; projectName: string; taskID: string; taskTitle: string; text: string; createdAt: string; alarm?: boolean }
export interface NowDone { taskID: string; title: string; projectID: string; projectName: string; doneAt: string }
/** `runningPeople` / `runningAgents` (contract 1.6.0, optional on older servers): who works on what `running` counts. */
export interface NowCounts { running: number; waiting: number; recentlyDone: number; silent: number; runningPeople?: number; runningAgents?: number }
export interface NowBlock { counts: NowCounts; running: NowActive[]; waiting: NowWaiting[]; recentlyDone: NowDone[]; silent: NowActive[] }
/** `now` is missing on old servers, `projects` with `compact=true`. */
export interface OverviewNow { serverTime: string; now?: NowBlock; projects?: OverviewProject[] }

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/** How long a prefetched answer waits for its first reader. */
export const PRIME_TTL_MS = 4_000;

/** Seat overview (contracts/seats.yaml 1.1.0): the Brain reports its seats, the PWA reads the last snapshot and the seats team members share (ADR 0049). */
export type SeatKind = 'claude' | 'codex' | 'instant';
export type SeatState = 'running' | 'free' | 'blocked';
export type SeatAmpel = 'gruen' | 'gelb' | 'rot';
export interface SeatsHeader {
	ampel?: SeatAmpel | null;
	freeForBrain?: number | null;
	codexUsedPct?: number | null;
	codexAllowedPct?: number | null;
	nextReset?: string | null;
	note?: string | null;
	/** Seats the Brain had to leave out (at most 24 tiles); they still count in the summary. */
	hiddenRunning?: number | null;
	hiddenFree?: number | null;
	hiddenBlocked?: number | null;
	/** 1.3.0 (card 42EBA1D0): seats lie free although cards are ready, with the Brain's reason (1.6.0: optional, the orchestrator sends none when the round named none). */
	idleWithWork?: { free: number; ready: number; reason?: string | null } | null;
	/** 1.5.0 (tools/seats.py): the Brain's head numbers over all seats, hidden ones included; freeDespiteReadyWork > 0 = seats idle with work ready. */
	verdicts?: { working?: number | null; waiting?: number | null; stuck?: number | null; free?: number | null; freeDespiteReadyWork?: number | null } | null;
}
/** 1.3.0: working arbeitet, waiting wartet berechtigt (auf `text`), stuck hängt (seit `since`, `text` = warum), idle wartet grundlos. */
export type SeatVerdictKind = 'working' | 'waiting' | 'stuck' | 'idle';
export interface SeatVerdict { kind: SeatVerdictKind; text?: string | null; since?: string | null }
export type SeatWaitingKind = 'question' | 'review' | 'deploy' | 'deleteConfirm' | 'chat' | 'other';
/** 1.3.0 (card 382D5679): the seat waits for a person. */
export interface SeatWaitingFor {
	person: string;
	personID?: string | null;
	kind: SeatWaitingKind;
	refID?: string | null;
	since?: string | null;
	text?: string | null;
}
export interface Seat {
	id: string;
	kind: SeatKind;
	state: SeatState;
	blockReason?: string | null;
	project?: string | null;
	projectID?: string | null;
	card?: string | null;
	taskID?: string | null;
	job?: string | null;
	since?: string | null;
	deadline?: string | null;
	lastSign?: string | null;
	tags?: string[];
	/** 1.3.0: what the order is doing now, one sentence. */
	activity?: string | null;
	verdict?: SeatVerdict | null;
	waitingFor?: SeatWaitingFor | null;
	/** 1.5.0 (Lino 4.12. 14:25): the last steps, oldest first, "HH:MM Schritt", at most 5. */
	history?: string[] | null;
	/** 1.8.0 (card 76496935): the time of each station change, and rework after a rejection. */
	trail?: PipelineStep[] | null;
	rework?: PipelineRework | null;
	/** 1.10.0: key of the machine the order runs on; absent = not reported. */
	machine?: string | null;
}
// 1.8.0 (card 76496935, contracts/seats.yaml): the right half of the pipeline as the orchestrator reports it.
export type PipelineStationName = 'ready' | 'work' | 'waiting' | 'test' | 'review' | 'merge' | 'release' | 'use';
export interface PipelineStation { id: 'test' | 'review' | 'merge'; state: 'running' | 'passed' | 'failed' | 'waiting'; since?: string | null; round?: number | null; reason?: string | null }
export interface PipelineStep { station: PipelineStationName; at: string; result?: 'passed' | 'failed' | null }
export interface PipelineRework { round: number; from?: 'test' | 'review' | null; reason?: string | null; at?: string | null }
export interface PipelineStuck { since?: string | null; reason: string }
export interface PipelineJam { station: PipelineStationName; since?: string | null; reason: string; project?: string | null; projectID?: string | null }
export interface PipelineCard { card: string; taskID?: string | null; mergedAt?: string | null }
export interface PipelineVersion { version?: string | null; state?: 'collecting' | 'draft' | 'published' | null; since?: string | null; cards?: PipelineCard[] | null; moreCards?: number | null }
export interface PipelineRelease { project: string; projectID?: string | null; published?: PipelineVersion | null; pending?: PipelineVersion | null; stuck?: PipelineStuck | null }
export interface PipelineDeployment {
	project: string;
	projectID?: string | null;
	target: string;
	version?: string | null;
	since?: string | null;
	pendingVersion?: string | null;
	next?: { person: string; personID?: string | null; text?: string | null } | null;
	stuck?: PipelineStuck | null;
}
/** Machine view (card 4DB2D02B, contracts/machines.yaml): what each device last reported; a missing value is unknown. */
export interface Machine {
	key: string;
	name: string;
	kind: 'laptop' | 'server' | 'cloud';
	reportedAt?: string;
	stale: boolean;
	cpuPercent?: number;
	memoryUsedGB?: number;
	memoryTotalGB?: number;
	diskFreeGB?: number;
	diskTotalGB?: number;
	slotsUsed?: number;
	slotsTotal?: number;
	capabilities: string[];
	note?: string;
	warning?: 'disk_low';
}
export interface MachinesResponse { serverTime: string; doneToday: number; machines: Machine[] }

/** Compute devices (card 6C6FC1E0, contracts/devices.yaml): Linux machines that run tests and builds. */
export interface DeviceLimits { cpu: number; ram: number; disk: number; when: 'always' | 'night' | 'idle' | 'night-idle' }
export interface DeviceJob {
	id: string;
	projectName?: string;
	kind: 'selfcheck' | 'test' | 'build';
	recipe?: string;
	commit?: string;
	state: 'queued' | 'running' | 'done';
	outcome?: 'passed' | 'failed' | 'timedOut' | 'rejected';
	seconds?: number;
	createdAt: string;
	startedAt?: string;
	finishedAt?: string;
	output?: string;
}
export type DeviceState = 'waiting' | 'expired' | 'online' | 'offline' | 'paused' | 'removing' | 'removed' | 'revoked';
export interface Device {
	id: string;
	name: string;
	state: DeviceState;
	paused: boolean;
	/** Only while paused: whether the device has the stop. */
	control?: 'requested' | 'confirmed' | 'unreachable';
	lastSeenAt?: string;
	codeExpiresAt?: string;
	limits?: DeviceLimits;
	chosen?: DeviceLimits;
	cores?: number;
	memoryGB?: number;
	diskUsedBytes?: number;
	os?: string;
	cpuPercent?: number;
	ramPercent?: number;
	recipes: string[];
	running: DeviceJob[];
	allowedProjects: number;
	projectCount: number;
	selfCheck?: DeviceJob['outcome'];
	removedCounted?: number;
	removedLeft: string[];
}
export interface DeviceProject { projectID: string; name: string; repository?: string; tests: boolean; builds: boolean }
export interface DeviceChoice { projectID: string; tests?: boolean; builds?: boolean }
export interface DeviceList { devices: Device[]; projects: DeviceProject[] }
export interface DeviceDetail { device: Device; projects: DeviceProject[]; newTests: boolean; newBuilds: boolean; jobs: DeviceJob[] }
export interface DeviceCode { deviceID: string; code: string; command: string; expiresAt: string }

/** Queue entry (contracts/seats.yaml 1.2.0, card 15E7AF83): `folge` waits for a seat, `wartet` on Lino, `rechenlauf` on a test run, `pruefung` is done. */
export type QueueType = 'folge' | 'wartet' | 'rechenlauf' | 'pruefung';
/** What the owner wished: start on the instant seat, or move to the front (priority 1 stays in front). */
export type QueueWish = 'startNow' | 'moveFirst';
export interface QueueEntry {
	id: string;
	type: QueueType;
	kind?: Exclude<SeatKind, 'instant'> | null;
	/** Card title (display). */
	card?: string | null;
	/** The Brain's plain-text reason. */
	reason?: string | null;
	project?: string | null;
	projectID?: string | null;
	taskID?: string | null;
	since?: string | null;
	deadline?: string | null;
	konto?: number | null;
	tags?: string[];
	rank?: number | null;
	/** 1 = Vorrang (e.g. Kubus), 2, 3. */
	priority?: number | null;
	priorityLabel?: string | null;
	model?: string | null;
	/** 1.3.0, type pruefung: who checks it (`since` = since when). */
	reviewer?: string | null;
	wish?: QueueWish | null;
	wishedAt?: string | null;
	/** 1.8.0: where a finished order stands, its path, rework and why it hangs. */
	station?: PipelineStation | null;
	trail?: PipelineStep[] | null;
	rework?: PipelineRework | null;
	stuck?: PipelineStuck | null;
	/** 1.10.0: key of the machine the entry waits for or runs on. */
	machine?: string | null;
}
/** `queue` is missing on servers before 1.2.0; the server already sorts it (rank, wishes, priority 1 in front). */
/** 1.3.0 (card 42EBA1D0): one of Lino's orders to the Brain. */
export type BrainOrderStatus = 'open' | 'assigned' | 'done' | 'question';
export interface BrainOrder {
	id: string;
	number?: number | null;
	text: string;
	status: BrainOrderStatus;
	deadline?: string | null;
	createdAt?: string | null;
	doneAt?: string | null;
	job?: string | null;
	card?: string | null;
	taskID?: string | null;
	projectID?: string | null;
	question?: string | null;
	/** 1.6.0: the question the Brain waits on, for the jump "Frage beantworten" (resolved by the server from "Frage 7F3A2B1C-0D"). */
	questionID?: string | null;
}
/** `queue` is missing on servers before 1.2.0, `orders` before 1.3.0; the server already sorts the queue (rank, wishes, priority 1 in front). */
export interface SeatsSnapshot { updatedAt: string; stale: boolean; header: SeatsHeader; seats: Seat[]; queue?: QueueEntry[]; orders?: BrainOrder[]; releases?: PipelineRelease[]; deployments?: PipelineDeployment[]; jams?: PipelineJam[] }
/** Fixed word for a blocked shared seat; the Brain's free text never reaches members. */
export type SeatBlockCategory = 'weeklyGoal' | 'timeWindow' | 'machineLoad' | 'disk' | 'quota' | 'other';
/** A team the owner belongs to and whether it sees the owner's seats (`isDefault`: no own setting saved yet). */
export interface SeatsTeamVisibility { teamID: string; teamName: string; memberCount: number; visible: boolean; isDefault: boolean }
/** A seat filtered by the server: project, card and times only when the reader may read the project, otherwise `otherProject`. */
export interface SharedSeat {
	id: string;
	kind: Exclude<SeatKind, 'instant'>;
	state: SeatState;
	blockCategory?: SeatBlockCategory | null;
	otherProject: boolean;
	project?: string | null;
	projectID?: string | null;
	card?: string | null;
	taskID?: string | null;
	since?: string | null;
	deadline?: string | null;
	lastSign?: string | null;
	/** 1.5.0 (Lino 4.12. 14:25): only in projects the member may read. */
	activity?: string | null;
	verdict?: SeatVerdict | null;
	history?: string[] | null;
	waitingFor?: SeatWaitingFor | null;
}
export interface SharedSeats {
	ownerID: string;
	ownerName: string;
	teamID: string;
	teamName: string;
	updatedAt: string;
	stale: boolean;
	/** total/free/running/blocked count the tiles; 1.7.0: the seats without tile as numbers, left out when zero. */
	counts: { total: number; free: number; running: number; blocked: number; hiddenRunning?: number; hiddenFree?: number; hiddenBlocked?: number };
	seats: SharedSeat[];
	/** 1.2.0: the owner's queue, filtered (no reason, model, wish); finished entries only as the number `checking`. */
	queue?: SharedQueueEntry[];
	checking?: number;
}
/** A queue entry a member sees: position, type, priority and deadline; project and card only when readable. */
export interface SharedQueueEntry {
	position: number;
	type: Exclude<QueueType, 'pruefung'>;
	otherProject: boolean;
	priority?: number | null;
	project?: string | null;
	projectID?: string | null;
	card?: string | null;
	taskID?: string | null;
	deadline?: string | null;
}
/** `visibleTo` and `shared` are missing on servers before 1.1.0. */
export interface SeatsResponse { serverTime: string; snapshot: SeatsSnapshot | null; visibleTo?: SeatsTeamVisibility[]; instant?: SeatInstant | null; shared?: SharedSeats[] }
/** The card handed to the own instant seat and not started yet. */
export interface SeatInstant { taskID: string; projectID: string; projectName: string; title: string; assignedAt: string }

/** Browsers refuse `keepalive` requests beyond 64 KB on their way at a time. */
const KEEPALIVE_BYTES = 60_000;

export function createApi(fetchFn: FetchLike = (i, init) => fetch(i, init), base = '/v1') {
	/**
	 * Identical GETs that overlap share one request (several views ask for the same list at the same time). Any write clears
	 * the table at its start and end, so a read issued after a write never joins an older, possibly stale one.
	 * `prime` starts reads early; the first reader within `PRIME_TTL_MS` takes the answer.
	 */
	const shared = new Map<string, { promise: Promise<unknown>; primed: boolean; expires: number }>();
	let priming = false;
	/**
	 * Counts the start and the end of every write (card 82DC34E0). A read that overlapped a write may carry the state from
	 * before it; landing after the write it would bring back an entry the action just removed ("weg, wieder da, weg").
	 */
	let writes = 0;
	/** A shared read whose lifetime overlapped a write is asked again (at most twice), so no view gets a state older than the write. */
	async function freshRead<T>(path: string): Promise<T> {
		for (let attempt = 0; ; attempt++) {
			const before = writes;
			const value = await send<T>('GET', path);
			if (before === writes || attempt >= 2) return value;
		}
	}
	/** Requests currently on their way; `whenQuiet` waits for this to drop to 0. */
	let pending = 0;
	const copy = <T>(v: T): T => (v !== null && typeof v === 'object' ? structuredClone(v) : v);

	/** `bearer` replaces the cookie session (recovery token); cookies are then not sent at all. */
	function request<T>(
		method: string,
		path: string,
		body?: unknown,
		bearer?: string,
		extraHeaders?: Record<string, string>,
		signal?: AbortSignal
	): Promise<T> {
		if (method !== 'GET') {
			shared.clear();
			writes++;
			const refused = noteSending(method, path, body);
			return send<T>(method, path, body, bearer, extraHeaders, signal)
				.then(
					(result) => {
						noteWrite(method, path, body, result);
						return result;
					},
					(error: unknown) => {
						refused();
						throw error;
					}
				)
				.finally(() => {
					writes++;
					shared.clear();
				});
		}
		if (bearer || extraHeaders || signal) return send<T>(method, path, body, bearer, extraHeaders, signal).then(withoutHandled);
		const hit = shared.get(path);
		if (hit && hit.expires > Date.now()) {
			hit.primed = false;
			if (hit.expires !== Infinity) shared.delete(path);
			return hit.promise.then((v) => withoutHandled(copy(v as T)));
		}
		const entry = { promise: undefined as unknown as Promise<unknown>, primed: priming, expires: Infinity };
		entry.promise = freshRead<T>(path).finally(() => {
			if (shared.get(path) !== entry) return;
			if (entry.primed) entry.expires = Date.now() + PRIME_TTL_MS;
			else shared.delete(path);
		});
		shared.set(path, entry);
		if (priming) entry.promise.catch(() => shared.get(path) === entry && shared.delete(path));
		return (entry.promise as Promise<T>).then(withoutHandled);
	}

	/** Bytes of the `keepalive` requests on their way. */
	let outliving = 0;
	async function send<T>(
		method: string,
		path: string,
		body?: unknown,
		bearer?: string,
		extraHeaders?: Record<string, string>,
		signal?: AbortSignal
	): Promise<T> {
		pending++;
		try {
			return await sendNow<T>(method, path, body, bearer, extraHeaders, signal);
		} finally {
			pending--;
		}
	}

	async function sendNow<T>(
		method: string,
		path: string,
		body?: unknown,
		bearer?: string,
		extraHeaders?: Record<string, string>,
		signal?: AbortSignal
	): Promise<T> {
		let response: Response;
		const content = body === undefined ? undefined : JSON.stringify(body);
		// Nothing on screen waits for a write any more: it must arrive even when the page is reloaded or closed right after the tap.
		const size = new Blob([content ?? '']).size;
		const keepalive = method !== 'GET' && outliving + size <= KEEPALIVE_BYTES;
		if (keepalive) outliving += size;
		try {
			// OAuth endpoints live outside the versioned `/v1` namespace.
			response = await fetchFn(path.startsWith('/oauth/') ? path : base + path, {
				method,
				credentials: bearer ? 'omit' : 'same-origin',
				signal,
				...(keepalive ? { keepalive } : {}),
				// The backend requires JSON for cookie-authenticated writes (CSRF protection).
				headers: {
					'Content-Type': 'application/json',
					Accept: 'application/json',
					...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
					...extraHeaders
				},
				body: content
			});
		} catch {
			throw new ApiError(0, 'network');
		} finally {
			if (keepalive) outliving -= size;
		}
		if (!response.ok) {
			let refusal: { reason?: string; sentence?: string } = {};
			try {
				refusal = ((await response.json()) as typeof refusal | null) ?? {};
			} catch {
				/* body is not JSON */
			}
			throw new ApiError(response.status, refusal.reason, refusal.sentence);
		}
		if (response.status === 204) return undefined as T;
		return (await response.json()) as T;
	}

	return {
		/** Starts the given reads right away (before the page knows it needs them); the first reader takes the answer. */
		prime: (reads: Array<() => Promise<unknown>>) => {
			priming = true;
			try {
				for (const read of reads) read().catch(() => undefined);
			} finally {
				priming = false;
			}
		},
		/**
		 * A read two parts of one screen need one after the other: the next caller within `PRIME_TTL_MS` takes this answer
		 * instead of asking again. A write drops it. For lists that a later, separate action should read fresh.
		 */
		shareNext: <T>(read: () => Promise<T>): Promise<T> => {
			priming = true;
			try {
				return read();
			} finally {
				priming = false;
			}
		},
		/**
		 * Resolves once no API request is outstanding and the browser is idle (or after `maxMs`): the point from which
		 * reads the first screen does not need (teams, labels, live refresh) may start without competing with it.
		 */
		/** Grows with the start and the end of every write; `viewCache` drops answers from before it. */
		writeStamp: () => writes,
		whenQuiet: async (maxMs = 3_000) => {
			const end = Date.now() + maxMs;
			for (;;) {
				await new Promise<void>((resolve) =>
					typeof requestIdleCallback === 'function' ? requestIdleCallback(() => resolve(), { timeout: 300 }) : setTimeout(resolve, 50)
				);
				if (pending === 0 || Date.now() >= end) return;
				await new Promise((resolve) => setTimeout(resolve, 50));
			}
		},
		capabilities: () => request<Capabilities>('GET', '/capabilities'),
		me: () => request<User>('GET', '/me'),
		/** contracts/voice.yaml: the own channel #brain, newest first; `cursor` is `nextCursor` of the previous page. */
		brainMessages: (cursor?: string | null) => request<ChannelMessagePage>('GET', `/channels/brain/messages${query({ limit: 50, cursor })}`),
		/** contracts/voice.yaml 1.6.0, Fragen klären per Gespräch (card C40D42B2). */
		startConversation: (focus?: PhoneFocus) => request<PhoneConversation>('POST', '/voice/conversations', { client: 'pwa', network: 'web', ...(focus ? { focus } : {}) }),
		/** Right, key, monthly amount and Mac state for the entry "Mit dem Brain sprechen" (card 18ADA170). */
		voiceConversationSettings: () => request<PhoneSettings>('GET', '/me/voice-conversation'),
		conversationPropose: (id: string, kind: string, itemID: string, body: { option?: string; text?: string }) =>
			request<{ confirm: string }>('POST', `/voice/conversations/${id}/agenda/${kind}/${itemID}/propose`, body),
		conversationConfirm: (id: string, kind: string, itemID: string) =>
			request<{ answer: string }>('POST', `/voice/conversations/${id}/agenda/${kind}/${itemID}/confirm`, {}),
		endConversation: (id: string, reason: string) => request<PhoneConversation>('POST', `/voice/conversations/${id}/end`, { reason }),
		registerBegin: (token: string, displayName: string) =>
			request<{ challengeID: string; options: CreationOptionsJSON }>('POST', '/auth/register/begin', {
				token,
				displayName
			}),
		registerFinish: (challengeID: string, credential: RegistrationPayload, passkeyName?: string) =>
			request<Session>('POST', '/auth/register/finish', { challengeID, credential, passkeyName }),
		loginBegin: () =>
			request<{ challengeID: string; options: RequestOptionsJSON }>('POST', '/auth/login/begin', {}),
		loginFinish: (challengeID: string, credential: AuthenticationPayload) =>
			request<Session>('POST', '/auth/login/finish', { challengeID, credential }),
		passwordLogin: (username: string, password: string) =>
			request<Session>('POST', '/auth/password/login', { username, password }),
		logout: () => request<void>('POST', '/auth/logout', {}),

		listProjects: () => request<Project[]>('GET', '/projects'),
		createProject: (name: string, parentID?: string | null) =>
			request<Project>('POST', '/projects', { name, parentID: parentID ?? null }),
		renameProject: (p: Project, name: string) =>
			request<Project>('PATCH', `/projects/${p.id}`, { version: p.version, name }),
		moveProject: (p: Project, parentID: string | null) =>
			request<Project>(
				'PATCH',
				`/projects/${p.id}`,
				parentID === null ? { version: p.version, moveToRoot: true } : { version: p.version, parentID }
			),
		/** Partial update; `description: ''` / `color: ''` clear the value (contracts/openapi.yaml). */
		updateProject: (p: Project, changes: { name?: string; description?: string; color?: string }) =>
			request<Project>('PATCH', `/projects/${p.id}`, { version: p.version, ...changes }),
		deleteProject: (id: string) => request<void>('DELETE', `/projects/${id}`),
		/**
		 * Places a project among its siblings (ADR 0012). Without `parentID` this is the viewer's own order only;
		 * with `parentID` (`null` = top level) the shared tree changes: needs `manage` and the project version.
		 */
		putProjectPosition: (p: Project, index: number, parentID?: string | null) =>
			request<Project>(
				'PUT',
				`/projects/${p.id}/position`,
				parentID === undefined ? { index } : { index, parentID, version: p.version }
			),

		// Per-account project state (contracts/project-state.yaml)
		putFavorite: (projectID: string, index?: number) =>
			request<{ items: { projectID: string; position: number }[] }>(
				'PUT',
				`/me/favorites/${projectID}`,
				index === undefined ? undefined : { index }
			),
		deleteFavorite: (projectID: string) => request<void>('DELETE', `/me/favorites/${projectID}`),
		listProjectPrefs: (includeDefaults = false) =>
			request<{ items: ProjectPrefs[] }>('GET', includeDefaults ? '/me/project-prefs?includeDefaults=true' : '/me/project-prefs'),
		getProjectPrefs: (projectID: string) => request<ProjectPrefs>('GET', `/me/project-prefs/${projectID}`),
		patchProjectPrefs: (projectID: string, revision: number, changes: ProjectPrefsChange) =>
			request<ProjectPrefs>('PATCH', `/me/project-prefs/${projectID}`, { revision, ...changes }),
		listProjectComments: (projectID: string) => request<ProjectComment[]>('GET', `/projects/${projectID}/comments`),
		/** `idempotencyKey` makes a retry after a lost response safe (same key + same text returns the original). */
		createProjectComment: (projectID: string, body: string, idempotencyKey?: string) =>
			request<ProjectComment>(
				'POST',
				`/projects/${projectID}/comments`,
				{ body },
				undefined,
				idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined
			),
		chatThreads: (projectID: string, unreadOnly = false) =>
			request<ChatThreads>('GET', `/projects/${projectID}/chat/threads${unreadOnly ? '?unreadOnly=true' : ''}`),
		/** Sets the read state of the own account to now; the key (`project`, `task:<id>`) keeps its colon. */
		markChatRead: (projectID: string, key: string) =>
			request<void>('POST', `/projects/${projectID}/chat/threads/${encodeURIComponent(key).replaceAll('%3A', ':')}/read`),
		projectNotifications: () => request<{ projects: ProjectNotify[] }>('GET', '/me/project-notifications'),
		/**
		 * `background`: a read the first screen does not wait for (the chip in the project header). It does not count as an
		 * outstanding request, so `whenQuiet` waiters (deferred reads, live refresh) do not start later because of it.
		 */
		projectNotify: (projectID: string, opts?: { background?: boolean }) =>
			opts?.background ? sendNow<ProjectNotify>('GET', `/projects/${projectID}/notifications`) : request<ProjectNotify>('GET', `/projects/${projectID}/notifications`),
		setProjectNotify: (projectID: string, body: ProjectNotifyBody) => request<ProjectNotify>('PUT', `/projects/${projectID}/notifications`, body),
		/** Deletes the own choice; the inherited one (or the account setting) applies again. */
		resetProjectNotify: (projectID: string) => request<ProjectNotify>('DELETE', `/projects/${projectID}/notifications`),
		chatRoleRequest: (projectID: string) => request<{ role?: ChatRoleAsk | null }>('GET', `/projects/${projectID}/chat/role-request`),
		requestChatRole: (projectID: string, role: ChatRoleAsk) => request<{ role?: ChatRoleAsk | null }>('POST', `/projects/${projectID}/chat/role-request`, { role }),
		roleAsks: () => request<RoleAsk[]>('GET', '/me/role-requests'),
		declineRoleAsk: (projectID: string, userID: string) => request<void>('DELETE', `/projects/${projectID}/role-requests/${userID}`),
		chatUnread: () => request<ChatUnread>('GET', '/me/chat/unread'),
		// Assistant in the sidebar (spec 10b): own conversations, questions to the runner, access requests.
		assistantChatStatus: (projectID?: string | null) =>
			request<AssistantChatStatus>('GET', projectID ? `/assistant/status?projectID=${encodeURIComponent(projectID)}` : '/assistant/status'),
		setAssistantRoute: (route: AssistantRouteName) => request<{ route: AssistantRouteName }>('PUT', '/assistant/route', { route }),
		assistantApiAccounts: () => request<{ userIDs: string[] }>('GET', '/admin/assistant/api-accounts'),
		allowAssistantApi: (userID: string) => request<void>('PUT', `/admin/assistant/api-accounts/${userID}`, {}),
		denyAssistantApi: (userID: string) => request<void>('DELETE', `/admin/assistant/api-accounts/${userID}`),
		requestAssistantAccess: () => request<{ requested: boolean }>('POST', '/assistant/access-requests', {}),
		assistantConversations: () => request<AssistantConversationSummary[]>('GET', '/assistant/conversations'),
		assistantConversation: (id: string) => request<AssistantConversationDetail>('GET', `/assistant/conversations/${id}`),
		deleteAssistantConversation: (id: string) => request<void>('DELETE', `/assistant/conversations/${id}`),
		sendAssistantMessage: (body: AssistantSendBody) => request<{ conversationID: string; message: AssistantChatMessage }>('POST', '/assistant/messages', body),
		withdrawAssistantMessage: (id: string) => request<AssistantChatMessage>('POST', `/assistant/messages/${id}/withdraw`, {}),
		retryAssistantMessage: (id: string) => request<AssistantChatMessage>('POST', `/assistant/messages/${id}/retry`, {}),
		assistantAction: (id: string, verb: 'send' | 'discard' | 'withdraw', text?: string) =>
			request<AssistantChatMessage>('POST', `/assistant/messages/${id}/action/${verb}`, text === undefined ? {} : { text }),
		assistantActionTarget: (id: string, taskID: string) => request<AssistantChatMessage>('POST', `/assistant/messages/${id}/action/target`, { taskID }),
		assistantAdmin: () => request<AssistantAdminOverview>('GET', '/admin/assistant-access'),
		grantAssistantAccount: (userID: string) => request<unknown>('PUT', `/admin/assistant-access/accounts/${userID}`, {}),
		revokeAssistantAccount: (userID: string) => request<void>('DELETE', `/admin/assistant-access/accounts/${userID}`),
		shareAssistantRunner: (deviceID: string, shared: boolean) =>
			request<unknown>(shared ? 'PUT' : 'DELETE', `/admin/assistant-access/runners/${deviceID}`, shared ? {} : undefined),
		decideAssistantRequest: (id: string, approve: boolean) => request<unknown>('POST', `/admin/assistant-access/requests/${id}/decide`, { approve }),
		/** Card 8D7100AF (contracts/decision-stack.yaml): everything that waits for a decision, newest first. */
		decisionStack: (projectID?: string) => request<DecisionStackPage>('GET', `/decision-stack${query({ projectID })}`),
		forYou: (params: { cursor?: string | null; limit?: number; projectID?: string; mode?: string } = {}) =>
			request<ForYouPage>('GET', `/feed${query({ ...params, bundled: 'true' })}`),
		actionRequest: (id: string) => request<ActionRequest>('GET', `/action-requests/${id}`),
		/** Card 5DE65616: pending connection requests of the brain in "Verbundene Apps". */
		listActionRequests: (state?: ActionRequest['state']) => request<ActionRequest[]>('GET', `/action-requests${state ? `?state=${state}` : ''}`),
		/** Card 5DE65616 V2: `dropProjectIDs` strikes projects of a connection request before it runs. */
		confirmActionRequest: (id: string, dropProjectIDs: string[] = []) =>
			request<ActionRequest>('POST', `/action-requests/${id}/confirm`, dropProjectIDs.length ? { dropProjectIDs } : undefined),
		rejectActionRequest: (id: string) => request<ActionRequest>('POST', `/action-requests/${id}/reject`),
		/** Card E0BAE513: one tap decides a bundle of deletion requests. */
		decideActionRequests: (decision: Decision, ids: string[]) => request<{ results: DecisionResult[] }>('POST', '/action-requests/decide', { decision, ids }),
		performAction: (method: string, path: string, body: unknown) => request<unknown>(method, path, body),
		/** contracts/usage.yaml; `until` is the browser's local calendar date. */
		usageSummary: (days: UsageDays, until: string) => request<UsageSummary>('GET', `/usage/summary?days=${days}&until=${until}`),
		usageSettings: () => request<UsageSettings>('GET', '/usage/settings'),
		/** Replaces all own prices and thresholds. */
		putUsageSettings: (body: SettingsUpdate) => request<UsageSettings>('PUT', '/usage/settings', body),
		overviewNow: (opts: { compact?: boolean; limit?: number } = {}) =>
			request<OverviewNow>('GET', `/overview/now${query({ compact: opts.compact ? 'true' : undefined, limit: opts.compact ? opts.limit : undefined })}`),
		/** Last snapshot of the Brain's seats; `snapshot` is null before the first report. */
		seats: () => request<SeatsResponse>('GET', '/seats'),
		/** `since`: start of the reader's day, for the number of tasks finished today. */
		machines: (since: string) => request<MachinesResponse>('GET', `/machines?since=${encodeURIComponent(since)}`),
		devices: () => request<DeviceList>('GET', '/devices'),
		device: (id: string) => request<DeviceDetail>('GET', `/devices/${id}`),
		addDevice: (body: { name: string; limits: DeviceLimits; projects: DeviceChoice[]; newTests: boolean; newBuilds: boolean }) =>
			request<DeviceCode>('POST', '/devices', body),
		setDeviceProjects: (id: string, body: { projects?: DeviceChoice[]; newTests?: boolean; newBuilds?: boolean }) =>
			request<DeviceDetail>('PUT', `/devices/${id}/projects`, body),
		changeDevice: (id: string, body: { name?: string; paused?: boolean; limits?: DeviceLimits }) => request<DeviceDetail>('PUT', `/devices/${id}`, body),
		removeDevice: (id: string, running: 'finish' | 'now' | 'revoke') => request<DeviceList>('DELETE', `/devices/${id}?running=${running}`),
		stopDevices: () => request<DeviceList>('POST', '/devices/stop', {}),
		queueDeviceJob: (body: { projectID: string; recipe: string; directory?: string }) => request<DeviceJob>('POST', '/devices/jobs', body),
		/** Hands one card to the own instant seat (replaces an earlier one). */
		assignInstantSeat: (taskID: string) => request<{ instant: SeatInstant | null }>('PUT', '/seats/instant', { taskID }),
		withdrawInstantSeat: () => request<{ instant: SeatInstant | null }>('DELETE', '/seats/instant'),
		/** Wish for one queue entry (owner only): start on the instant seat or move to the front; the answer is the new snapshot. */
		seatsWish: (entryID: string, action: QueueWish) =>
			request<SeatsSnapshot>('POST', `/seats/queue/${encodeURIComponent(entryID)}/wish`, { action }),
		/** Shows or hides the own seats for one team; the answer is the new list. */
		setSeatsVisibility: (teamID: string, visible: boolean) =>
			request<{ visibleTo: SeatsTeamVisibility[] }>('PUT', '/seats/visibility', { teamID, visible }),
		feed: (params: { projectID?: string; before?: string | null; limit?: number } = {}) =>
			request<FeedPage>('GET', `/activity${query({ projectID: params.projectID, before: params.before, limit: params.limit })}`),

		/** `compact`: without descriptions, with `excerpt` their first 200 characters; `doneLimit`: of the finished cards only the last changed ones (openapi 0.3.0, ignored by older servers). */
		listTasks: (projectID?: string, includeLabels = false, lean: { compact?: boolean; excerpt?: boolean; doneLimit?: number } = {}) =>
			request<Task[]>('GET', `/tasks${query({ projectID, includeLabels: includeLabels ? 'true' : undefined, compact: lean.compact ? 'true' : undefined, excerpt: lean.excerpt ? 'true' : undefined, doneLimit: lean.doneLimit })}`),
		createTask: (projectID: string, title: string, extra: { description?: string; columnID?: string | null } = {}) =>
			request<Task>('POST', '/tasks', { projectID, title, ...extra }),
		updateTask: (
			t: Task,
			/** `projectID` moves the card; `withSubtasks` takes its subtasks along (contracts/openapi.yaml). */
			changes: Partial<Pick<Task, 'title' | 'description' | 'status' | 'projectID'>> & { withSubtasks?: boolean }
		) => {
			const write = (version: number) => request<Task>('PATCH', `/tasks/${t.id}`, { version, ...changes });
			return write(t.version).catch(async (e: unknown) => {
				// The card on screen may be the last state seen (card 2ECC9F8C): older version, edited fields untouched.
				// Typed text only: a move or a status change on an outdated card stays a conflict the person sees.
				const typed = Object.keys(changes).every((k) => k === 'title' || k === 'description');
				if (!typed || !(e instanceof ApiError && e.isConflict)) throw e;
				const current = (await request<TaskContext>('GET', `/tasks/${t.id}/context`)).task;
				const untouched = (Object.keys(changes) as ('title' | 'description')[]).every((k) => (current[k] ?? null) === (t[k] ?? null));
				if (!untouched) throw e;
				return write(current.version);
			});
		},
		deleteTask: (id: string) => request<void>('DELETE', `/tasks/${id}`),
		/** Deleted cards of projects the person may edit (contracts/openapi.yaml, ADR 0054). */
		listTrash: () => request<TrashEntry[]>('GET', '/trash'),
		restoreTask: (id: string) => request<Task>('POST', `/tasks/${id}/restore`),

		// Project columns and board (contracts/project-columns.yaml)
		/** Without descriptions: board cards show none, the card itself loads its own. */
		projectBoard: (projectID: string, doneLimit?: number) => request<BoardResponse>('GET', `/projects/${projectID}/board${query({ compact: 'true', doneLimit })}`),
		createColumn: (projectID: string, body: { name: string; color?: string; isDone?: boolean; index?: number }) =>
			request<ProjectColumn>('POST', `/projects/${projectID}/columns`, body),
		applyColumnTemplate: (projectID: string, source: string) =>
			request<ProjectColumn[]>('POST', `/projects/${projectID}/columns/template`, { source }),
		updateColumn: (c: { id: string; projectID: string; version: number }, changes: { name?: string; color?: string; isDone?: boolean; index?: number }) =>
			request<ProjectColumn>('PATCH', `/projects/${c.projectID}/columns/${c.id}`, { version: c.version, ...changes }),
		deleteColumn: (c: { id: string; projectID: string; version: number }, moveTo?: string) =>
			request<void>('DELETE', `/projects/${c.projectID}/columns/${c.id}${query({ moveTo, version: c.version })}`),
		moveTaskToColumn: (t: Task, columnID: string | null, index?: number) =>
			request<Task>('PUT', `/tasks/${t.id}/column`, { version: t.version, columnID, ...(index === undefined ? {} : { index }) }),

		// Agents (contracts/agents.yaml)
		pairDevice: (label: string) => request<Pairing>('POST', '/agents/devices', { label }),
		listDevices: () => request<RunnerDevice[]>('GET', '/agents/devices'),
		revokeDevice: (id: string) => request<void>('DELETE', `/agents/devices/${id}`),
		createBinding: (b: { projectID: string; deviceID: string; repositoryKey: string; label: string }) =>
			request<RunnerBinding>('POST', '/agents/bindings', b),
		/** Revokes one project binding; the device and its other bindings stay (card 54374037). */
		revokeBinding: (id: string) => request<void>('DELETE', `/agents/bindings/${id}`),
		releaseJob: (j: { id: string; taskID: string; bindingID: string; taskRevision: number; mode: 'clarify' | 'implement'; scope: string }) =>
			request<AgentJob>('POST', '/agents/jobs', j),
		jobDetail: (id: string) => request<JobDetail>('GET', `/agents/jobs/${id}`),
		stopJob: (id: string) => request<AgentJob>('POST', `/agents/jobs/${id}/stop`, {}),
		listJobs: (params: { state?: JobState | ''; projectID?: string; taskID?: string; before?: string | null; limit?: number } = {}) =>
			request<JobPage>(
				'GET',
				`/agents/jobs${query({ state: params.state, projectID: params.projectID, taskID: params.taskID, before: params.before, limit: params.limit })}`
			),

		// Responsibility (contracts/assignments.yaml); older servers answer 404.
		forMe: () => request<ForMe>('GET', '/for-me'),
		listAssignees: (projectID: string) => request<Assignee[]>('GET', `/projects/${projectID}/assignees`),
		setTaskAssignee: (taskID: string, assigneeID: string | null) => request<Task>('PUT', `/tasks/${taskID}/assignee`, { assigneeID }),
		/** Hands a card to an agent connection of its project (card D784060E); null takes it back. */
		setTaskConnection: (taskID: string, connectionID: string | null) => request<Task>('PUT', `/tasks/${taskID}/assignee-connection`, { connectionID }),
		setQuestionAssignee: (questionID: string, assigneeID: string | null) => request<Question>('PUT', `/questions/${questionID}/assignee`, { assigneeID }),
		setReviewAssignee: (reviewID: string, assigneeID: string | null) => request<Review>('PUT', `/reviews/${reviewID}/assignee`, { assigneeID }),

		// Planning (contracts/planning-ext.yaml)
		getPlanning: (taskID: string) => request<PlanningTask>('GET', `/planning/tasks/${taskID}`),
		putPlanning: (taskID: string, data: PlanningData) =>
			request<PlanningTask>('PUT', `/planning/tasks/${taskID}`, data),
		board: (projectID: string, status: TaskStatus) =>
			request<PlanningTask[]>('GET', `/planning/board${query({ projectID, status })}`),
		today: (timeZone: string) => request<PlanningTask[]>('GET', `/planning/today${query({ timeZone, includeOverdue: 'true' })}`),
		upcoming: (timeZone: string) => request<PlanningTask[]>('GET', `/planning/upcoming${query({ timeZone })}`),
		upNext: (timeZone: string) => request<PlanningTask[]>('GET', `/planning/up-next${query({ timeZone })}`),
		schedule: (from: string, to: string, projectID?: string) =>
			request<ScheduleResponse>('GET', `/planning/schedule${query({ from, to, projectID })}`),
		unscheduled: (projectID?: string) => request<PlanningTask[]>('GET', `/planning/unscheduled${query({ projectID })}`),
		timeline: (p: { from: string; to: string; timeZone: string; projectID?: string; groupID?: string; limit?: string; cursor?: string }) =>
			request<TimelineResponse>('GET', `/planning/timeline${query(p)}`),
		timelineUnscheduled: (p: { projectID?: string; groupID?: string }) =>
			request<{ items: TimelineUnscheduled[]; total: number }>('GET', `/planning/timeline/unscheduled${query(p)}`),
		scheduleTask: (taskID: string, body: ScheduleUpdate) => request<PlanningTask>('PATCH', `/tasks/${taskID}/schedule`, body),
		setAutoStart: (taskID: string, body: { version: number; enabled: boolean; deviceID?: string }) =>
			request<PlanningTask>('PUT', `/tasks/${taskID}/auto-start`, body),
		autoStartSetting: () => request<{ allowed: boolean; updatedAt?: string | null }>('GET', '/settings/auto-start'),
		setAutoStartSetting: (allowed: boolean) => request<{ allowed: boolean; updatedAt?: string | null }>('PUT', '/settings/auto-start', { allowed }),
		dependencies: (taskID: string) => request<Task[]>('GET', `/planning/tasks/${taskID}/dependencies`),
		addDependency: (taskID: string, prerequisiteID: string) =>
			request<void>('PUT', `/planning/tasks/${taskID}/dependencies`, { prerequisiteID }),
		removeDependency: (taskID: string, prerequisiteID: string) =>
			request<void>('DELETE', `/planning/tasks/${taskID}/dependencies/${prerequisiteID}`),
		taskGraph: (projectID: string, includeSubprojects: boolean) =>
			request<TaskGraphData>('GET', `/planning/dependencies${query({ projectID, includeSubprojects: includeSubprojects ? 'true' : undefined })}`),
		/** Everything the graph view needs in one call (tasks with title/status/due date, edges, milestones with members). */
		taskGraphDetails: (projectID: string, includeSubprojects: boolean) =>
			request<TaskGraphData>('GET', `/planning/dependencies${query({ projectID, includeSubprojects: includeSubprojects ? 'true' : undefined, details: 'true' })}`),
		milestones: (projectID: string) =>
			request<MilestoneWithTasks[]>('GET', `/planning/milestones${query({ projectID })}`),
		createMilestone: (projectID: string, title: string, dueAt: string | null) =>
			request<Milestone>('POST', '/planning/milestones', { projectID, title, dueAt }),
		deleteMilestone: (id: string) => request<void>('DELETE', `/planning/milestones/${id}`),
		assignMilestoneTask: (milestoneID: string, taskID: string) =>
			request<void>('PUT', `/planning/milestones/${milestoneID}/tasks/${taskID}`),
		unassignMilestoneTask: (milestoneID: string, taskID: string) =>
			request<void>('DELETE', `/planning/milestones/${milestoneID}/tasks/${taskID}`),

		// Discovery (contracts/discovery.yaml)
		/** `sort: 'recent'`: tasks only, last changed first, one page without a cursor. */
		search: (criteria: Criteria & { sort?: 'recent' }, cursor?: string | null) =>
			request<Page<SearchHit>>('GET', `/search${query({ ...criteria, cursor, timeZone: criteria.due ? localTimeZone() : null })}`),
		listLabels: (cursor?: string | null) => request<Page<Label>>('GET', `/labels${query({ cursor, limit: 100 })}`),
		createLabel: (name: string) => request<Label>('POST', '/labels', { name }),
		deleteLabel: (id: string) => request<void>('DELETE', `/labels/${id}`),
		listFilters: (cursor?: string | null) =>
			request<Page<SavedFilter>>('GET', `/filters${query({ cursor, limit: 100 })}`),
		createFilter: (name: string, criteria: Criteria) => request<SavedFilter>('POST', '/filters', { name, criteria }),
		updateFilter: (f: SavedFilter, changes: { name?: string; criteria?: Criteria }) =>
			request<SavedFilter>('PATCH', `/filters/${f.id}`, {
				name: changes.name ?? f.name,
				criteria: changes.criteria ?? f.criteria,
				version: f.version
			}),
		deleteFilter: (id: string) => request<void>('DELETE', `/filters/${id}`),
		filterResults: (id: string, cursor?: string | null) =>
			request<Page<SearchHit>>('GET', `/filters/${id}/results${query({ cursor, timeZone: localTimeZone() })}`),
		taskLabels: (taskID: string) => request<Page<Label>>('GET', `/tasks/${taskID}/labels${query({ limit: 100 })}`),
		addTaskLabel: (taskID: string, labelID: string) => request<void>('PUT', `/tasks/${taskID}/labels/${labelID}`),
		removeTaskLabel: (taskID: string, labelID: string) =>
			request<void>('DELETE', `/tasks/${taskID}/labels/${labelID}`),

		// Collaboration (contracts/collaboration.yaml)
		listComments: (taskID: string, thread?: CommentThread) => {
			const q = !thread ? '' : thread === 'task' ? '?thread=task' : 'questionID' in thread ? `?questionID=${thread.questionID}` : `?reviewID=${thread.reviewID}`;
			return request<Comment[]>('GET', `/tasks/${taskID}/comments${q}`);
		},
		createComment: (taskID: string, body: string, thread?: CommentThread) =>
			request<Comment>('POST', `/tasks/${taskID}/comments`, { body, ...(thread && thread !== 'task' ? thread : {}) }),
		updateComment: (c: Comment, body: string) =>
			request<Comment>('PATCH', `/tasks/${c.taskID}/comments/${c.id}`, { body, version: c.version }),
		reactToComment: (c: Comment, kind: ReactionKind, note?: string) =>
			request<Reaction[]>('PUT', `/tasks/${c.taskID}/comments/${c.id}/reactions/${kind}`, note ? { note } : undefined),
		removeReaction: (c: Comment, kind: ReactionKind) => request<Reaction[]>('DELETE', `/tasks/${c.taskID}/comments/${c.id}/reactions/${kind}`),
		deleteComment: (c: Comment) =>
			request<void>('DELETE', `/tasks/${c.taskID}/comments/${c.id}`, { version: c.version }),
		listCriteria: (taskID: string) => request<Criterion[]>('GET', `/tasks/${taskID}/acceptance-criteria`),
		createCriterion: (taskID: string, text: string) =>
			request<Criterion>('POST', `/tasks/${taskID}/acceptance-criteria`, { text }),
		updateCriterion: (c: Criterion, changes: { text?: string; completed?: boolean }) =>
			request<Criterion>('PATCH', `/tasks/${c.taskID}/acceptance-criteria/${c.id}`, {
				...changes,
				version: c.version
			}),
		deleteCriterion: (c: Criterion) =>
			request<void>('DELETE', `/tasks/${c.taskID}/acceptance-criteria/${c.id}`, { version: c.version }),
		activity: (taskID: string, cursor?: string | null) =>
			request<Page<Activity>>('GET', `/tasks/${taskID}/activity${query({ cursor, limit: 100 })}`),

		/** Live view of a card: sessions (all) and the newest events; `cursor` = nextCursor of the previous page. */
		taskLive: (taskID: string, cursor?: string | null, limit = 50) =>
			request<LiveTask>('GET', `/tasks/${taskID}/live${query({ cursor, limit })}`),

		// Sharing (contracts/sharing.yaml)
		/** Restricted directory: only people with an existing relation; `q` needs at least two characters. */
		searchUsers: (q: string) => request<DirectoryUser[]>('GET', `/users/search${query({ q, limit: 8 })}`),
		listTeams: () => request<Team[]>('GET', '/teams'),
		createTeam: (name: string) => request<Team>('POST', '/teams', { name }),
		teamInvitations: () => request<TeamMembership[]>('GET', '/team-invitations'),
		teamMembers: (teamID: string) => request<TeamMembership[]>('GET', `/teams/${teamID}/members`),
		putTeamMember: (teamID: string, userID: string, isAdmin: boolean) =>
			request<TeamMembership>('PUT', `/teams/${teamID}/members`, { userID, isAdmin }),
		removeTeamMember: (teamID: string, userID: string) =>
			request<void>('DELETE', `/teams/${teamID}/members/${userID}`),
		acceptTeam: (teamID: string) => request<void>('POST', `/teams/${teamID}/accept`, {}),
		/** Profile pictures (docs/PROFILBILD-API.md): versions of everyone with a picture this account may see. */
		listAvatars: () => request<{ avatars: Record<string, string> }>('GET', '/avatars'),
		setAvatar: (data: string) => request<{ version: string }>('PUT', '/me/avatar', { data }),
		removeAvatar: () => request<void>('DELETE', '/me/avatar'),
		listGrants: (projectID: string) => request<ProjectGrant[]>('GET', `/projects/${projectID}/grants`),
		/** Everybody with a share, those of parent projects included (nearest first); readable from the read role on. */
		listAccess: (projectID: string) => request<ProjectGrant[]>('GET', `/projects/${projectID}/grants?inherited=true`),
		putGrant: (projectID: string, principalType: PrincipalType, principalID: string, role: Role) =>
			request<ProjectGrant>('PUT', `/projects/${projectID}/grants`, { principalType, principalID, role }),
		deleteGrant: (projectID: string, grantID: string) =>
			request<void>('DELETE', `/projects/${projectID}/grants/${grantID}`),
		setInheritance: (p: Project, inherits: boolean) =>
			request<EffectiveVisibility>('PUT', `/projects/${p.id}/inheritance`, { version: p.version, inherits }),
		setAgentStart: (p: Project, agentStart: AgentStartRule) =>
			request<EffectiveVisibility>('PUT', `/projects/${p.id}/agent-start`, { version: p.version, agentStart }),
		transferOwner: (p: Project, ownerType: PrincipalType, ownerID: string) =>
			request<EffectiveVisibility>('PUT', `/projects/${p.id}/owner`, { version: p.version, ownerType, ownerID }),
		visibility: (projectID: string, userID?: string) =>
			request<EffectiveVisibility>('GET', `/projects/${projectID}/visibility${query({ userID })}`),

		// Attachments (contracts/attachments.yaml)
		listAttachments: (taskID: string) => request<Attachment[]>('GET', `/tasks/${taskID}/attachments`),
		beginAttachment: (input: Omit<Attachment, 'id' | 'status'>) =>
			request<UploadCapability>('POST', '/attachments/begin', input),
		/** The capability token replaces the session for this single PUT; cookies are not sent. */
		async uploadAttachment(cap: UploadCapability, data: Blob): Promise<void> {
			let response: Response;
			try {
				response = await fetchFn(cap.uploadURL, {
					method: 'PUT',
					credentials: 'omit',
					headers: { 'Content-Type': 'application/octet-stream', Authorization: `Bearer ${cap.token}` },
					body: data
				});
			} catch {
				throw new ApiError(0, 'network');
			}
			if (!response.ok) throw new ApiError(response.status, `upload_${response.status}`);
		},
		completeAttachment: (id: string, thread?: { questionID?: string; reviewID?: string }) =>
			request<Attachment>('POST', `/attachments/${id}/complete`, thread ?? {}),
		abortAttachment: (id: string) => request<void>('DELETE', `/attachments/${id}`),
		/** Marks a completed file superseded (greyed out and folded) or valid again. */
		setAttachmentSuperseded: (id: string, superseded: boolean) =>
			request<Attachment>('POST', `/attachments/${id}/superseded`, { superseded }),
		attachmentPreviewURL: (id: string) => `${base}/attachments/${id}/preview`,
		/** The server's small JPEG for tiles (card 0192C7E4); an older server ignores the query and sends the original. */
		attachmentThumbURL: (id: string) => `${base}/attachments/${id}/preview?size=small`,
		attachmentViewURL: (id: string) => `${base}/attachments/${id}/view`,
		attachmentDownloadURL: (id: string) => `${base}/attachments/${id}/download`,

		// Repository sync (contracts/project-sync.yaml)
		getProjectSync: (projectID: string) => request<ProjectSync>('GET', `/projects/${projectID}/sync`),
		deleteProjectBinding: (projectID: string, repository: string) =>
			request<ProjectSync>('DELETE', `/projects/${projectID}/bindings?repository=${encodeURIComponent(repository)}`),
		putProjectSync: (projectID: string, body: { repository?: string; staleAfterDays?: number }) =>
			request<ProjectSync>('PUT', `/projects/${projectID}/sync`, body),

		// Situation lights (contracts/system-status.yaml)
		systemStatus: () => request<SystemStatusResponse>('GET', '/system-status'),
		assistantStatus: () => request<AssistantStatus>('GET', '/admin/assistant'),

		// Command center (contracts/command-center.yaml)
		commandCenter: (p: CommandCenterParams) =>
			request<CommandCenter>(
				'GET',
				`/command-center${query({
					scope: p.scope,
					projectID: p.projectID,
					view: p.view,
					includeSubprojects: p.includeSubprojects === undefined ? undefined : String(p.includeSubprojects),
					lane: p.lane,
					kind: p.kind,
					hasQuestion: p.hasQuestion === undefined ? undefined : String(p.hasQuestion),
					sort: p.sort,
					includeSubtasks: p.includeSubtasks === undefined ? undefined : String(p.includeSubtasks),
					laneLimit: p.laneLimit,
					updatesLimit: p.updatesLimit,
					limit: p.limit,
					offset: p.offset,
					dashboard: p.dashboard ? 'true' : undefined,
					timeZone: p.timeZone
				})}`
			),
		listQuestions: (p: { projectID?: string; state?: 'open' | 'answered' | 'all'; includeSubprojects?: boolean; limit?: number } = {}) =>
			request<Question[]>(
				'GET',
				`/questions${query({ projectID: p.projectID, state: p.state ?? 'open', includeSubprojects: p.includeSubprojects === undefined ? undefined : String(p.includeSubprojects), limit: p.limit })}`
			),
		question: (id: string) => request<Question>('GET', `/questions/${id}`),
		withdrawQuestion: (id: string) => request<Question>('POST', `/questions/${id}/withdraw`),
		answerQuestion: (id: string, answer: string, freeText?: boolean) => request<Question>('POST', `/questions/${id}/answer`, freeText ? { answer, freeText: true } : { answer }),
		listReviews: (p: { projectID?: string; state?: Review['state'] | 'all'; limit?: number; brainRecommended?: boolean } = {}) =>
			request<Review[]>('GET', `/reviews${query({ projectID: p.projectID, state: p.state ?? 'pending', limit: p.limit, brainRecommended: p.brainRecommended === undefined ? undefined : String(p.brainRecommended) })}`),
		/** `variantID`: the chosen variant, required by the server when accepting a review with variants. */
		decideReview: (taskID: string, decision: 'accept' | 'request_changes', note?: string, variantID?: string) =>
			request<Review>('POST', `/tasks/${taskID}/review/decision`, { decision, note: note || undefined, variantID: variantID || undefined }),
		undoReviewDecision: (taskID: string) => request<Review>('POST', `/tasks/${taskID}/review/undo`),
		taskContext: (taskID: string) => request<TaskContext>('GET', `/tasks/${taskID}/context`),

		// Plan approval and pipeline of a card (contracts/pipeline.yaml); older servers answer 404.
		taskPipeline: (taskID: string) => request<TaskPipeline>('GET', `/tasks/${taskID}/pipeline`),
		decidePlan: (taskID: string, { decision, version, comment }: PlanDecisionInput) =>
			request<TaskPipeline>('POST', `/tasks/${taskID}/plan/decision`, { decision, version, comment: comment || undefined }),
		/** Stage 2 (card B926E7D8): only a failed step goes back to pending; the server counts the fix round. */
		retryPipelineStep: (taskID: string, step: PipelineStepName, { planVersion, note }: RetryInput) =>
			request<TaskPipeline>('POST', `/tasks/${taskID}/pipeline/steps/${step}/retry`, { planVersion, note: note?.trim() || undefined }),
		/** `planVersion`: the version the state is based on; the server refuses (`plan_changed`) when the plan moved on. */
		// Execution on a runner (stage 3, docs/PLAN-PIPELINE-STUFE-3.md section 3).
		startPipelineExecution: (taskID: string, { id, bindingID }: StartInput) =>
			request<TaskPipeline>('POST', `/tasks/${taskID}/pipeline/execution`, { id, bindingID }),
		continuePipelineExecution: (taskID: string, { planVersion }: ContinueInput) =>
			request<TaskPipeline>('POST', `/tasks/${taskID}/pipeline/execution/continue`, { planVersion }),
		stopPipelineExecution: (taskID: string) => request<TaskPipeline>('POST', `/tasks/${taskID}/pipeline/execution/stop`, {}),
		pipelineSettings: (projectID: string) => request<PipelineSettings>('GET', `/projects/${projectID}/pipeline-settings`),
		updatePipelineSettings: (projectID: string, body: SettingsPatch & { revision: number }) =>
			request<PipelineSettings>('PATCH', `/projects/${projectID}/pipeline-settings`, body),
		setTaskStructure: (taskID: string, body: { kind?: string; parentTaskID?: string | null }) => request<unknown>('PUT', `/tasks/${taskID}/structure`, body),
		projectStructure: (projectID: string) => request<ProjectStructure>('GET', `/projects/${projectID}/structure`),
		putAgentBrief: (projectID: string, text: string, version: number) =>
			request<AgentBrief>('PUT', `/projects/${projectID}/agent-brief`, { text, version }),

		// Identity (contracts/identity.yaml)
		listPasskeys: () => request<Passkey[]>('GET', '/me/passkeys'),
		renamePasskey: (id: string, name: string) => request<void>('PATCH', `/me/passkeys/${id}`, { name }),
		revokePasskey: (id: string) => request<void>('DELETE', `/me/passkeys/${id}`),
		addPasskeyBegin: () => request<RegistrationBegin>('POST', '/me/passkeys/begin', {}),
		addPasskeyFinish: (challengeID: string, credential: RegistrationPayload, passkeyName?: string) =>
			request<void>('POST', '/me/passkeys/finish', { challengeID, credential, passkeyName }),
		getPreferences: () => request<Preferences>('GET', '/me/preferences'),
		putPreferences: (body: Preferences) => request<Preferences>('PUT', '/me/preferences', body),
		listSessions: () => request<SessionInfo[]>('GET', '/me/sessions'),
		revokeSession: (id: string) => request<void>('DELETE', `/me/sessions/${id}`),
		revokeOtherSessions: () => request<void>('POST', '/me/sessions/revoke-others', {}),
		/** Admin only: issues a one-time recovery code for an account (shown once, replaces older codes). */
		issueRecovery: (accountID: string, sendEmail = false) =>
			request<IssuedRecovery>('POST', `/identity/accounts/${encodeURIComponent(accountID)}/recovery`, sendEmail ? { sendEmail: true } : {}),
		redeemRecovery: (code: string) => request<RecoveryToken>('POST', '/identity/recovery/redeem', { code }),
		recoveryPasskeyBegin: (bearer: string) =>
			request<RegistrationBegin>('POST', '/identity/recovery/passkeys/begin', {}, bearer),
		recoveryPasskeyFinish: (bearer: string, challengeID: string, credential: RegistrationPayload, name?: string) =>
			request<void>(
				'POST',
				'/identity/recovery/passkeys/finish',
				{ challengeID, credential, passkeyName: name },
				bearer
			),

		// OAuth consent and grants (contracts/oauth-mcp.yaml)
		/** `search` is the raw query string of the authorization request, passed through unchanged. */
		oauthAuthorize: (search: string) => request<ConsentRequest>('GET', `/oauth/authorize${search}`),
		oauthConsent: (consentToken: string, approve: boolean, projectIDs: string[], connectionName?: string) =>
			request<{ redirect_uri: string }>('POST', '/oauth/consent', {
				consent_token: consentToken,
				approve,
				project_ids: approve ? projectIDs : [],
				...(approve && connectionName !== undefined ? { connection_name: connectionName } : {})
			}),
		listOAuthGrants: () => request<OAuthGrant[]>('GET', '/oauth/grants'),
		// Notifications (contracts/push.yaml) and e-mail (contracts/mail.yaml)
		listPushDevices: () => request<PushDevice[]>('GET', '/push/devices'),
		revokePushDevice: (id: string) => request<void>('DELETE', `/push/devices/${id}`),
		getPushPrefs: () => request<PushPrefs>('GET', '/me/push-prefs'),
		setPushPrefs: (body: Partial<PushPrefs>) => request<PushPrefs>('POST', '/me/push-prefs', body),
		sendPushTest: () => request<PushTestResult>('POST', '/push/test', {}),
		/** Whether the server can send APNs notifications at all (signed-in users; /health/ready no longer says). */
		pushServerEnabled: async () => {
			try {
				return Boolean((await request<{ enabled?: boolean }>('GET', '/push/status')).enabled);
			} catch {
				return false;
			}
		},
		getEmail: () => request<EmailStatus>('GET', '/me/email'),
		setEmail: (email: string) => request<{ status: string; expiresAt: string }>('POST', '/me/email', { email }),
		removeEmail: () => request<void>('DELETE', '/me/email'),
		sendTestEmail: () => request<{ status: string }>('POST', '/me/email/test', {}),
		confirmEmail: (token: string) => request<void>('POST', '/email/confirm', { token }),

		renameOAuthGrant: (id: string, name: string) => request<OAuthGrant>('PATCH', `/oauth/grants/${id}`, { name }),
		/** Connections that reach a project (needs manage); the role is capped by the connection's owner. */
		listProjectConnections: (projectID: string) => request<ProjectConnection[]>('GET', `/projects/${projectID}/connections`),
		getHandoverConnection: (projectID: string) => request<{ connection?: HandoverConnection | null }>('GET', `/projects/${projectID}/handover-connection`),
		addProjectConnection: (projectID: string, grantID: string) => request<ProjectConnection[]>('PUT', `/projects/${projectID}/connections`, { grantID }),
		removeProjectConnection: (projectID: string, grantID: string) => request<void>('DELETE', `/projects/${projectID}/connections/${grantID}`),
		/** Notice "connection wanted a project": allow adds the project to the connection, ignore silences the notice. */
		allowAccessRequest: (id: string) => request<void>('POST', `/connection-access-requests/${id}/allow`, {}),
		ignoreAccessRequest: (id: string) => request<void>('POST', `/connection-access-requests/${id}/ignore`, {}),
		revokeOAuthGrant: (id: string) => request<void>('DELETE', `/oauth/grants/${id}`),
		/** ADR 0037: explicit projects plus the rule; a plain list is sent without `selection` (replaces a rule). */
		setOAuthGrantSelection: (id: string, sel: Selection) => {
			const body = selectionBody(sel);
			return request<OAuthGrant>('PUT', `/oauth/grants/${id}/projects`, { project_ids: body.projectIDs, ...(body.selection ? { selection: body.selection } : {}) });
		},
		// Project groups (ADR 0037, contracts/connections.yaml 1.7.0); person session only.
		listProjectGroups: async () => (await request<{ groups: ProjectGroup[] }>('GET', '/project-groups')).groups,
		createProjectGroup: (name: string, projectIDs: string[]) =>
			request<{ group: ProjectGroup; changes: SelectionChange[] }>('POST', '/project-groups', { name, projectIDs }),
		updateProjectGroup: (id: string, patch: { name?: string; projectIDs?: string[] }, dryRun = false) =>
			request<{ group: ProjectGroup; changes: SelectionChange[] }>('PATCH', `/project-groups/${id}${dryRun ? '?dryRun=true' : ''}`, patch),
		deleteProjectGroup: (id: string, dryRun = false) =>
			request<{ changes: SelectionChange[] }>('DELETE', `/project-groups/${id}${dryRun ? '?dryRun=true' : ''}`),
		groupsOfProject: async (projectID: string) => (await request<{ groupIDs: string[] }>('GET', `/projects/${projectID}/groups`)).groupIDs,
		setGroupsOfProject: (projectID: string, groupIDs: string[], dryRun = false) =>
			request<{ groupIDs: string[]; changes: SelectionChange[] }>('PUT', `/projects/${projectID}/groups${dryRun ? '?dryRun=true' : ''}`, { groupIDs }),
		previewSelection: (sel: Selection) => request<SelectionPreview>('POST', '/project-selection/preview', selectionBody(sel)),

		// Brain mandates (contracts/connections.yaml 1.2.0, ADR 0032 addendum): one per connection; person session only, OAuth tokens get 401.
		/** One entry per connection that ever got a mandate, newest first. After a revocation the entry stays, with `active: false`. */
		listBrainMandates: async () => (await request<{ mandates: BrainMandate[] }>('GET', '/settings/brain-mandate')).mandates,
		/** ADR 0037: mandate with a rule (groups, "all except"). */
		/** `flags` (cards 23CF1A21 and 0843D13A): the person's switches; a switch left out keeps its stored value. */
		putBrainMandateSelection: (grantID: string, sel: Selection, flags: { autoIncludeNewProjects?: boolean; allowDeletionRequests?: boolean } = {}) =>
			request<BrainMandate>('PUT', '/settings/brain-mandate', {
				grantID,
				...selectionBody(sel),
				...(flags.autoIncludeNewProjects === undefined ? {} : { autoIncludeNewProjects: flags.autoIncludeNewProjects }),
				...(flags.allowDeletionRequests === undefined ? {} : { allowDeletionRequests: flags.allowDeletionRequests })
			}),
		/** Revokes the mandate of one connection at once; the others stay. Idempotent. */
		revokeBrainMandate: (grantID: string) => request<void>('DELETE', `/settings/brain-mandate/${encodeURIComponent(grantID)}`),
		/** Decisions made under the mandate, newest first (at most 200). */
		listBrainAudit: async () => (await request<{ items: BrainAuditItem[] }>('GET', '/settings/brain-mandate/audit')).items,
		/** Card 5DE65616: takes back a change of the brain (for `connection.revoked` it restores the connection). */
		undoBrainAudit: (id: string) => request<{ undone: number }>('POST', `/settings/brain-mandate/audit/${encodeURIComponent(id)}/undo`, {}),

		// Outgoing webhook (contracts/webhook.yaml, ADR 0035): person session only. The API never returns the address, only a mask.
		getWebhook: () => request<WebhookSettings>('GET', '/settings/webhook'),
		/** Fields that are left out stay as they are; `url: null` deletes the webhook. Errors: 400 webhook_*, 404 project, 409 encryption_key_missing / webhook_not_configured. */
		updateWebhook: (body: UpdateWebhook) => request<WebhookSettings>('PUT', '/settings/webhook', body),
		deleteWebhook: () => request<void>('DELETE', '/settings/webhook'),
		/** Sends a test call at once and returns its protocol entry (429 rate_limited: one per 10 s). */
		testWebhook: () => request<WebhookDelivery>('POST', '/settings/webhook/test', {}),
		/** The last 50 deliveries, newest first. */
		listWebhookDeliveries: async () => (await request<{ items: WebhookDelivery[] }>('GET', '/settings/webhook/deliveries')).items,

		// Deploy targets (contracts/deploy.yaml, ADR 0039, card 354ADE12): person session only. Passwords and keys are write-only.
		listDeployTargets: async (projectID: string) =>
			(await request<{ items: DeployTarget[] }>('GET', `/projects/${encodeURIComponent(projectID)}/deploy-targets`)).items,
		createDeployTarget: (projectID: string, body: DeployTargetWrite) => request<DeployTarget>('POST', `/projects/${encodeURIComponent(projectID)}/deploy-targets`, body),
		/** Missing fields stay; an endpoint change needs a new secret in the same call (400 deploy_credentials_required). */
		updateDeployTarget: (id: string, body: DeployTargetWrite) => request<DeployTarget>('PATCH', `/deploy-targets/${encodeURIComponent(id)}`, body),
		deleteDeployTarget: (id: string) => request<void>('DELETE', `/deploy-targets/${encodeURIComponent(id)}`),
		// GitHub per person (contracts/deploy.yaml 1.3.0): own installations of the operator's app and the repository of a project.
		githubOverview: () => request<GitHubOverview>('GET', '/github'),
		githubConnect: (mode: GitHubConnectMode) => request<{ url: string }>('POST', '/github/connect', { mode }),
		githubSetup: (state: string, installationID: string, code?: string) => request<GitHubSetupAnswer>('POST', '/github/setup', { state, installationID, code }),
		githubCallback: (state: string, code: string) => request<{ connections: GitHubConnection[] }>('POST', '/github/callback', { state, code }),
		githubRepositories: (id: string) => request<GitHubRepositoryList>('GET', `/github/connections/${encodeURIComponent(id)}/repositories`),
		removeGitHubConnection: (id: string) => request<void>('DELETE', `/github/connections/${encodeURIComponent(id)}`),
		githubAssignments: (projectID: string) => request<{ items: GitHubAssignment[] }>('GET', `/projects/${encodeURIComponent(projectID)}/github-repositories`),
		assignGitHubRepository: (projectID: string, connectionID: string, repository: string) =>
			request<GitHubAssignment>('POST', `/projects/${encodeURIComponent(projectID)}/github-repositories`, { connectionID, repository }),
		unassignGitHubRepository: (projectID: string, id: string) =>
			request<void>('DELETE', `/projects/${encodeURIComponent(projectID)}/github-repositories/${encodeURIComponent(id)}`),
		/** Connection test (read only). Unconfirmed SFTP: code deploy_host_key_unconfirmed plus offeredHostKey. */
		testDeployTarget: (id: string) => request<DeployTestResult>('POST', `/deploy-targets/${encodeURIComponent(id)}/test`, {}),
		/** The server scans again and stores the key only when the fingerprint still matches (409 deploy_host_key_changed). */
		confirmDeployHostKey: (id: string, fingerprint: string) => request<DeployTarget>('POST', `/deploy-targets/${encodeURIComponent(id)}/host-key`, { fingerprint }),
		/** Read-only compare of a repo manifest with the server. */
		/** Repositories and branches the compare can choose from; the server asks GitHub, not the target. */
		deployGitHub: (id: string, repository?: string, signal?: AbortSignal) =>
			request<DeployGitHubInfo>('GET', `/deploy-targets/${encodeURIComponent(id)}/github${repository ? `?repository=${encodeURIComponent(repository)}` : ''}`, undefined, undefined, undefined, signal),
		/** Preview of PhpStorm's deployment.xml, pasted or read from the repository; the target stays unchanged (manage). */
		importPhpStorm: (id: string, body: { xml: string; server?: string } | { fromRepository: true; server?: string }) =>
			request<DeployPhpStormResult>('POST', `/deploy-targets/${encodeURIComponent(id)}/phpstorm`, body),
		/** The server reads the repository state from GitHub; nothing from this device is sent. */
		compareDeployTarget: (id: string, choice: { repository: string; ref: string; inspectDependencies?: boolean }, signal?: AbortSignal) =>
			request<DeployCompareResult>('POST', `/deploy-targets/${encodeURIComponent(id)}/compare`, choice, undefined, undefined, signal),
		/** Upload plans and runs of a target (newest first). Only a person with manage approves; nothing else writes to a server. */
		/** Plans an upload of the repository state (default branch without `ref`); `only` limits it to server paths, `deletes` names server files to remove (contracts/deploy.yaml 1.9.0). */
		createDeployPlan: (targetID: string, body: { repository?: string; ref?: string; only?: string[]; deletes?: string[]; note?: string; partial?: DeployPartialUpload[] }) =>
			request<DeployPlanResult>('POST', `/deploy-targets/${encodeURIComponent(targetID)}/plans`, body),
		/** Repo state against the server for one file, with the line endings of both sides. */
		deployDiff: (targetID: string, body: { serverPath: string; repository?: string; ref?: string }) =>
			request<DeployDiffResult>('POST', `/deploy-targets/${encodeURIComponent(targetID)}/diff`, body),
		/** Opens a pull request that takes the server state of these repo paths into the repository ("← holen"). */
		deployPullRequest: (targetID: string, body: { paths: string[]; repository?: string; blocks?: DeployPartialUpload[]; baseCommit?: string }) =>
			request<DeployPullRequestResult>('POST', `/deploy-targets/${encodeURIComponent(targetID)}/pull-request`, body),
		deployPlans: (targetID: string) => request<{ items: DeployPlan[] }>('GET', `/deploy-targets/${encodeURIComponent(targetID)}/plans`),
		deployPlan: (id: string) => request<DeployPlan>('GET', `/deploy-plans/${encodeURIComponent(id)}`),
		requestDeployPlan: (id: string) => request<DeployPlan>('POST', `/deploy-plans/${encodeURIComponent(id)}/request`, {}),
		/** `confirmProd` only when the person confirmed production; the server refuses a production run without it. */
		approveDeployPlan: (id: string, overrideDrift: boolean, confirmProd = false) =>
			request<DeployPlan>('POST', `/deploy-plans/${encodeURIComponent(id)}/approve`, { overrideDrift, ...(confirmProd ? { confirmProd } : {}) }),
		rejectDeployPlan: (id: string, reason = '') => request<DeployPlan>('POST', `/deploy-plans/${encodeURIComponent(id)}/reject`, reason ? { reason } : {}),
		/** Plans the way back of the latest run; writes nothing until approved. */
		rollbackDeployPlan: (id: string) => request<DeployPlanResult>('POST', `/deploy-plans/${encodeURIComponent(id)}/rollback`, {})
	};
}

export type Api = ReturnType<typeof createApi>;
export const api = createApi();
