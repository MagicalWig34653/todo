/**
 * Sentences for locks the app knows before asking the server (permission concept 5.2). Same wording as the server
 * (Sources/TodoKit/Sharing/Denial.swift): what is missing, why, who can change it.
 */
import { hasRole, isOwner, roleOf } from './access.js';
import type { Project, Role } from './api.js';
import { t } from './i18n/index.js';

type Owned = Pick<Project, 'role' | 'ownerType' | 'ownerName'>;

/** Who manages the project, as a phrase inside a sentence. */
export function managerOf(project: Owned): string {
	const name = project.ownerName?.trim();
	if (!name) return t('lock.ownerUnknown');
	return project.ownerType === 'team' ? t('lock.teamAdmins', { name }) : name;
}

/** A name phrase such as "die Administration …" may open a sentence. */
const startSentences = (s: string): string => s.replace(/(^|\. )(\p{Ll})/gu, (_, before: string, first: string) => before + first.toUpperCase());

/** The project role is too low. */
export const needSentence = (project: Owned, need: Role, key: 'lock.need' | 'lock.decide' = 'lock.need'): string =>
	startSentences(t(key, { need: t(`sharing.role.${need}`), have: t(`sharing.role.${roleOf(project)}`), who: managerOf(project) }));

/** A sentence with a `{who}` slot: agent start, sharing, pipeline settings and the like. */
export const whoSentence = (key: Parameters<typeof t>[0], project: Owned): string => startSentences(t(key, { who: managerOf(project) }));

/**
 * Why a pending question or review cannot be decided by this account, or `null` when it can (or the project is unknown:
 * then the server answers). Mirrors the server: answering needs comment, deciding needs edit, a named review belongs to
 * that person and the management, and whatever continues an agent run is the owner's alone.
 */
export function decideLock(
	project: (Owned & Pick<Project, 'isOwner'>) | undefined,
	entry: { kind: 'question' | 'review'; reviewerID?: string | null; reviewerName?: string | null; meID?: string }
): string | null {
	if (!project) return null;
	const need: Role = entry.kind === 'question' ? 'comment' : 'edit';
	// At a review nothing else says what is locked, so its sentence names the deciding (finding B14).
	if (!hasRole(roleOf(project), need)) return entry.kind === 'question' ? needSentence(project, need) : needSentence(project, need, 'lock.decide');
	if (entry.kind === 'review' && entry.reviewerID && entry.reviewerID !== entry.meID && roleOf(project) !== 'manage')
		return t('lock.reviewNamed', { name: entry.reviewerName?.trim() || t('lock.namedPerson') });
	return null;
}
