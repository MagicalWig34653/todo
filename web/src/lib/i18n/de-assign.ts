/** Responsibility (card E9300901, ADR 0043): merged into `de`. */
export const deAssign = {
	'assign.field': 'Zuständig',
	'assign.connection': 'Agent: Verbindung „{name}“',
	'assign.agent': 'Agent „{name}“',
	'assign.nobody': 'Niemand',
	'assign.otherPerson': 'eine andere Person',
	'assign.for': 'Für {name}',
	'assign.decides': 'Entscheidet: {name}',
	'assign.handover': 'Jemand anderem geben',
	'assign.handoverTo': 'Wem geben?',
	'assign.choose': 'Person wählen',
	'assign.chip': 'Zuständig: {name}',
	'assign.chipUnknown': 'Zugewiesen',
	'assign.mine': 'Meine',
	'assign.emptyMine': 'Keine Karte ist dir zugewiesen.',
	'forYou.kind.task': 'Karte',
	'forYou.mineTruncated': 'Nicht alle Einträge werden angezeigt.',
	'error.invalid_assignee': 'Diese Person kann hier nicht zuständig sein.',
	'error.not_the_reviewer': 'Diese Review entscheidet eine andere Person.',
	'error.question_not_open': 'Diese Frage ist nicht mehr offen.'
} as const;
