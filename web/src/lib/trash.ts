/** Full days left until a card in the trash is removed for good; 0 once the moment has passed. */
export function daysLeft(purgeAt: string, now = new Date()): number {
	return Math.max(0, Math.ceil((new Date(purgeAt).getTime() - now.getTime()) / 86_400_000));
}
