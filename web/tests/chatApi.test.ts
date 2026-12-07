import { describe, expect, it } from 'vitest';
import { createApi, type FetchLike } from '../src/lib/api';

const P = '2FCBB03D-997B-4C08-80CB-9FBD69226666';
const T = '0DCBB03D-997B-4C08-80CB-9FBD69226644';

function recorder(...responses: Response[]) {
	const calls: { url: string; init?: RequestInit }[] = [];
	let i = 0;
	const fetchFn: FetchLike = async (url, init) => {
		calls.push({ url, init });
		return responses[Math.min(i++, responses.length - 1)].clone();
	};
	return { calls, api: createApi(fetchFn) };
}

describe('chat api (contracts/chat.yaml)', () => {
	it('lists threads, optionally only the unread ones', async () => {
		const { calls, api } = recorder(Response.json({ projectID: P, role: 'edit', canWriteProjectChat: true, canWriteCards: true, unreadTotal: 0, threads: [] }));
		await api.chatThreads(P);
		await api.chatThreads(P, true);
		expect(calls[0].url).toBe(`/v1/projects/${P}/chat/threads`);
		expect(calls[1].url).toBe(`/v1/projects/${P}/chat/threads?unreadOnly=true`);
	});
	it('marks a thread read with POST, key colon kept', async () => {
		const { calls, api } = recorder(new Response(null, { status: 204 }));
		await api.markChatRead(P, `task:${T}`);
		await api.markChatRead(P, 'project');
		expect(calls[0].url).toBe(`/v1/projects/${P}/chat/threads/task:${T}/read`);
		expect(calls[0].init?.method).toBe('POST');
		expect(calls[1].url).toBe(`/v1/projects/${P}/chat/threads/project/read`);
	});
	it('reads and writes the prefs and reads the account counter', async () => {
		const { calls, api } = recorder(Response.json({ notifyProjectChat: true }));
		expect(await api.chatPrefs(P)).toEqual({ notifyProjectChat: true });
		await api.setChatPrefs(P, { notifyProjectChat: true });
		expect(calls[1].init?.method).toBe('PUT');
		expect(JSON.parse(calls[1].init?.body as string)).toEqual({ notifyProjectChat: true });
		await api.setChatPrefs(P, { notifyMentions: false });
		expect(JSON.parse(calls[2].init?.body as string)).toEqual({ notifyMentions: false });
		await api.chatUnread();
		expect(calls[3].url).toBe('/v1/me/chat/unread');
	});
	it('asks for a role and reads the open request', async () => {
		const { calls, api } = recorder(Response.json({ role: 'edit' }));
		expect(await api.chatRoleRequest(P)).toEqual({ role: 'edit' });
		expect(calls[0].url).toBe(`/v1/projects/${P}/chat/role-request`);
		await api.requestChatRole(P, 'edit');
		expect(calls[1].url).toBe(`/v1/projects/${P}/chat/role-request`);
		expect(calls[1].init?.method).toBe('POST');
		expect(JSON.parse(calls[1].init?.body as string)).toEqual({ role: 'edit' });
	});
});
