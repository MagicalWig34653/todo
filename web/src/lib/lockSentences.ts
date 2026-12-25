/**
 * Sentences for locks the app knows before asking the server (permission concept 5.2). Same wording as the server
 * (Sources/TodoKit/Sharing/Denial.swift): what is missing, why, who can change it.
 */
import { roleOf } from './access.js';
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
export const needSentence = (project: Owned, need: Role): string =>
	startSentences(t('lock.need', { need: t(`sharing.role.${need}`), have: t(`sharing.role.${roleOf(project)}`), who: managerOf(project) }));

/** A sentence with a `{who}` slot: agent start, sharing, pipeline settings and the like. */
export const whoSentence = (key: Parameters<typeof t>[0], project: Owned): string => startSentences(t(key, { who: managerOf(project) }));
