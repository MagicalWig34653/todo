/** The server's own sentence of a refused action (403, permission concept 5.2); `undefined` for every other error. */
export function refusal(e: unknown): string | undefined {
	const { status, sentence } = (e ?? {}) as { status?: unknown; sentence?: unknown };
	return status === 403 && typeof sentence === 'string' && sentence ? sentence : undefined;
}
