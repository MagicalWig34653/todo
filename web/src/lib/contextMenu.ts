import type { Attachment } from 'svelte/attachments';

/**
 * Right click, menu key and Shift+F10 open the row's own menu instead of the browser's. The keys are handled
 * here because macOS sends no contextmenu event for them.
 */
export function contextMenu(open: () => void): Attachment<HTMLElement> {
	return (node) => {
		const show = (e: Event) => {
			e.preventDefault();
			open();
		};
		const key = (e: KeyboardEvent) => {
			if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) show(e);
		};
		node.addEventListener('contextmenu', show);
		node.addEventListener('keydown', key);
		return () => {
			node.removeEventListener('contextmenu', show);
			node.removeEventListener('keydown', key);
		};
	};
}
