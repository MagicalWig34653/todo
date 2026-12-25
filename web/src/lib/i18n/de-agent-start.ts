/** Who may start agents in a project (card 4F2C1AE5). The sentences match the refusals of the server. */
export const deAgentStart = {
	'agentStart.title': 'Agenten starten',
	'agentStart.question': 'Wer darf hier Agenten starten?',
	'agentStart.rule.owner': 'Nur Eigentümer',
	'agentStart.rule.owner.help': 'Niemand sonst startet hier Agenten.',
	'agentStart.rule.manage': 'Ab Verwalten',
	'agentStart.rule.manage.help': 'Eigentümer und alle mit der Rolle Verwalten.',
	'agentStart.rule.edit': 'Ab Bearbeiten',
	'agentStart.rule.edit.help': 'Eigentümer und alle mit der Rolle Bearbeiten oder Verwalten.',
	'agentStart.note': 'Gilt nur für dieses Projekt, nicht für Unterprojekte. Agenten laufen auf dem Mac der Person, die sie startet. Verliert jemand das Recht, enden seine offenen Läufe hier; später verbindet er seinen Mac neu.',
	'agentStart.saved': 'Gespeichert.',
	'agentStart.onlyPerson': 'Agenten starten darf hier nur {owner}.',
	'agentStart.onlyTeam': 'Agenten starten dürfen hier nur {owner}.',
	'agentStart.fromRole': 'Agenten starten darf man hier ab der Rolle „{role}“.',
	'agentStart.changePerson': 'Ändern kann das {owner} im Projekt unter „Teilen“.',
	'agentStart.changeTeam': 'Ändern können das {owner} im Projekt unter „Teilen“.',
	'agentStart.teamAdmins': 'die Admins des Teams „{name}“',
	'agentStart.unknownTeamAdmins': 'die Admins des Teams',
	'agentStart.unknownOwner': 'die Person, der das Projekt gehört'
} as const;
