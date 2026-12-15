import type { Snippet } from 'svelte';
import { KEYS, readJSON, writeJSON } from './localPrefs.js';

/** Cross-component UI state: quick-add dialog, header toolbar slot, sidebar collapse, data change tick. */
class Ui {
	quickAdd = $state(false);
	/** Header toolbar (breadcrumb and actions) contributed by the current page. */
	toolbar = $state.raw<Snippet | null>(null);
	/** Desktop sidebar collapsed (device-local, `todo.sidebarCollapsed`). */
	sidebarCollapsed = $state(readJSON<boolean>(KEYS.sidebar, false));
	/** Bumped when something outside the open page created or changed tasks (quick add), so the page reloads. */
	changeTick = $state(0);
	/** Bumped when grants, ownership or team membership changed, so share buttons and overviews reload. */
	accessTick = $state(0);
	/** Project being dragged in the sidebar (HTML5 drag data is not readable during dragover). */
	dragProjectID = $state<string | null>(null);
	/**
	 * At least the menu breakpoint (768 px, `menu:`): sidebar instead of the tab bar (UX step 3). Sidebar and the header's
	 * account menu are rendered only for their width, so each control exists once in the page (screen readers, tests).
	 */
	wide = $state(false);

	constructor() {
		if (typeof window === 'undefined' || !window.matchMedia) return;
		const q = window.matchMedia('(min-width: 768px)');
		this.wide = q.matches;
		q.addEventListener('change', (e) => (this.wide = e.matches));
	}

	toggleSidebar() {
		this.sidebarCollapsed = !this.sidebarCollapsed;
		writeJSON(KEYS.sidebar, this.sidebarCollapsed);
	}
}
export const ui = new Ui();
