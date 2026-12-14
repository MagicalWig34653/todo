const TIME: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit' };
const time = new Intl.DateTimeFormat('de-DE', TIME);
const dayAndTime = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', ...TIME });

/** "14:16"; with `ref`, a moment on another day reads "03.12., 14:16" (or what `otherDay` returns). '' without a valid time. */
export function clockTime(at: string | null | undefined, ref?: Date, otherDay: (d: Date) => string = (d) => dayAndTime.format(d)): string {
	if (!at) return '';
	const d = new Date(at);
	if (!Number.isFinite(d.getTime())) return '';
	return ref && d.toDateString() !== ref.toDateString() ? otherDay(d) : time.format(d);
}
