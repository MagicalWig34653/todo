import { KEYS, readJSON, removeKey, writeJSON } from './localPrefs.js';
import { readSidebarWidth } from './sidebarWidth.js';

/** Cross-component UI state: quick-add dialog, sidebar collapse and width, data change tick. */
class Ui {
	quickAdd = $state(false);
	/** Desktop sidebar collapsed (device-local, `todo.sidebarCollapsed`). */
	sidebarCollapsed = $state(readJSON<boolean>(KEYS.sidebar, false));
	/** Chosen width of the side panel in px (device-local, `todo.sidebarWidth`); null is the standard width. */
	sidebarWidth = $state(readSidebarWidth());
	/** ⌘K asks the search field of the side panel to take the focus; the field clears it. */
	searchFocus = $state(false);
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

	/** Stores the current side panel width; while dragging only `sidebarWidth` changes. */
	saveSidebarWidth() {
		if (this.sidebarWidth === null) removeKey(KEYS.sidebarWidth);
		else writeJSON(KEYS.sidebarWidth, this.sidebarWidth);
	}
}
export const ui = new Ui();
