/** Who may start agents in a project (card 4F2C1AE5): the rule of the owner and the sentence for people it leaves out. */
import type { AgentStartRule, Project } from './api.js';
import { isOwner } from './access.js';
import { t } from './i18n/index.js';

/** Fewest people first. */
export const AGENT_START_RULES: readonly AgentStartRule[] = ['owner', 'manage', 'edit'];

/** Servers without the right only let the owner start. */
export const mayStartAgents = (p: Pick<Project, 'canStartAgent' | 'isOwner'>): boolean => p.canStartAgent ?? isOwner(p);

/** Who may start and who can change that; the server refuses with the same sentences (AgentStartRight.swift). */
export function agentStartSentence(p: Pick<Project, 'agentStart' | 'ownerType' | 'ownerName'>): string {
	const name = p.ownerName?.trim();
	const team = p.ownerType === 'team';
	const owner = team ? (name ? t('agentStart.teamAdmins', { name }) : t('agentStart.unknownTeamAdmins')) : (name || t('agentStart.unknownOwner'));
	const rule = p.agentStart ?? 'owner';
	const who = rule === 'owner' ? t(team ? 'agentStart.onlyTeam' : 'agentStart.onlyPerson', { owner }) : t('agentStart.fromRole', { role: t(`sharing.role.${rule}`) });
	return `${who} ${t(team ? 'agentStart.changeTeam' : 'agentStart.changePerson', { owner })}`;
}
