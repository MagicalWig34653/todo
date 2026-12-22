/** Projects whose content never goes to the cloud voice (card 1645237C): what the administrator's list shows. */
export interface LocalOnlyProject {
	id: string;
	name?: string | null;
	path?: string | null;
	owner?: string | null;
	parentID?: string | null;
	selected: boolean;
	/** "Kubus" project: local only whatever is chosen. */
	always: boolean;
}

export interface LocalOnlyOverview {
	locked: boolean;
	projects: LocalOnlyProject[];
}

export interface ChecklistRow {
	id: string;
	label: string | null;
	owner: string | null;
	checked: boolean;
	disabled: boolean;
	/** Why the row is covered without being chosen itself. */
	reason: 'always' | 'parent' | null;
}

export function checklistRows(projects: LocalOnlyProject[], chosen: Set<string>, locked: boolean): ChecklistRow[] {
	const parents = new Map(projects.map((p) => [p.id, p.parentID ?? null]));
	const underChosen = (id: string) => {
		const seen = new Set<string>();
		for (let up = parents.get(id); up && !seen.has(up); up = parents.get(up)) {
			if (chosen.has(up)) return true;
			seen.add(up);
		}
		return false;
	};
	return projects.map((p) => {
		const reason = p.always ? 'always' : underChosen(p.id) ? 'parent' : null;
		return {
			id: p.id,
			label: p.path ?? p.name ?? null,
			owner: p.owner ?? null,
			checked: reason !== null || chosen.has(p.id),
			disabled: locked || reason !== null,
			reason
		};
	});
}

/** Value of the setting voice.localOnlyProjects; empty means "nothing chosen" (the setting is reset then). */
export const storedValue = (chosen: Set<string>) => [...chosen].sort().join(',');
