/** "14:16", on another day "03.12., 14:16", or '' without a valid time. */
export function clockTime(at: string | null | undefined, ref: Date): string {
	if (!at) return '';
	const reported = new Date(at);
	if (!Number.isFinite(reported.getTime())) return '';
	const older = reported.toDateString() !== ref.toDateString();
	return reported.toLocaleString('de-DE', { ...(older ? { day: '2-digit', month: '2-digit' } : {}), hour: '2-digit', minute: '2-digit' });
}
