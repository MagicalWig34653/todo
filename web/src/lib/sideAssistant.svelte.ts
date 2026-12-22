/** Open state of the assistant column (concept 10.4): one column for the whole app, it stays open when the view changes. */
class SideAssistant {
	open = $state(false);
	toggle() {
		this.open = !this.open;
	}
	close() {
		this.open = false;
	}
}
export const sideAssistant = new SideAssistant();
