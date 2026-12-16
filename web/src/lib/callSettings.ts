/** The night's rest for calls of the own account (card A9A5A6F2, contracts/calls.yaml: /v1/me/call-settings). */
import { ApiError } from './api.js';
import { t } from './i18n/index.js';

export interface QuietWindow {
	/** HH:MM, Berlin time. */
	quietStart: string;
	quietEnd: string;
}

export interface CallSettings extends QuietWindow {
	timeZone: string;
	/** null as long as the defaults apply. */
	updatedAt: string | null;
}

/** Why the two fields cannot be saved; null when they can. A time field reports '' while it is empty or incomplete. */
export function quietWindowProblem(start: string, end: string): 'incomplete' | 'equal' | null {
	if (!start || !end) return 'incomplete';
	return start === end ? 'equal' : null;
}

export const quietSavedText = (w: QuietWindow): string => t('settings.data.quiet.saved', { start: w.quietStart, end: w.quietEnd });

type FetchFn = (input: string, init?: RequestInit) => Promise<Response>;
const browserFetch: FetchFn = (i, init) => fetch(i, init);

async function call(fetchFn: FetchFn, init: RequestInit): Promise<CallSettings> {
	let res: Response;
	try {
		res = await fetchFn('/v1/me/call-settings', { credentials: 'same-origin', signal: AbortSignal.timeout(20_000), ...init, headers: { Accept: 'application/json', ...(init.body ? { 'Content-Type': 'application/json' } : {}) } });
	} catch {
		throw new ApiError(0, 'network');
	}
	if (!res.ok) {
		let reason: string | undefined;
		try {
			reason = ((await res.json()) as { reason?: string }).reason;
		} catch {
			/* not JSON */
		}
		throw new ApiError(res.status, reason);
	}
	return (await res.json()) as CallSettings;
}

export const fetchCallSettings = (fetchFn: FetchFn = browserFetch): Promise<CallSettings> => call(fetchFn, { method: 'GET' });

export const saveCallSettings = ({ quietStart, quietEnd }: QuietWindow, fetchFn: FetchFn = browserFetch): Promise<CallSettings> =>
	call(fetchFn, { method: 'PUT', body: JSON.stringify({ quietStart, quietEnd }) });
