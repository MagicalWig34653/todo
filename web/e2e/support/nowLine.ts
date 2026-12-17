/**
 * The number of things that wait for the person, read from the status line of "Für dich" ("· 1 Frage und 2 Reviews warten auf
 * dich"): every kind has its own number, so the total is their sum. 0 for an absent line (null or empty text).
 */
export function waitingTotal(text: string | null | undefined): number {
	return (text?.match(/\d+/g) ?? []).reduce((sum, n) => sum + Number(n), 0);
}
