// @vitest-environment happy-dom
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError } from '../src/lib/api.js';
import { auth } from '../src/lib/auth.svelte.js';
import PasswordPage from '../src/lib/components/settings/PasswordPage.svelte';

// Card ECA2D9C1: the password form says that it is busy, where it failed, and who can switch password sign-in on.
describe('password form', () => {
	let view: object | undefined;
	afterEach(async () => {
		if (view) await unmount(view);
		view = undefined;
		document.body.innerHTML = '';
		auth.user = null;
		vi.restoreAllMocks();
	});

	const $ = <T extends Element = HTMLElement>(selector: string) => document.querySelector<T>(selector);
	const button = () => $<HTMLButtonElement>('button[type="submit"]')!;

	function show(isAdmin = false) {
		auth.user = { id: '1', username: 'anna', displayName: 'Anna', isAdmin } as NonNullable<typeof auth.user>;
		view = mount(PasswordPage, { target: document.body });
	}
	async function showForm() {
		vi.spyOn(api, 'capabilities').mockResolvedValue({ password: true } as Awaited<ReturnType<typeof api.capabilities>>);
		show();
		await vi.waitFor(() => expect($('form')).not.toBeNull());
	}
	function fill(current: string, next: string, repeat = next) {
		for (const [id, value] of [['password-current', current], ['password-new', next], ['password-repeat', repeat]]) {
			const input = $<HTMLInputElement>(`#${id}`)!;
			input.value = value;
			input.dispatchEvent(new Event('input', { bubbles: true }));
		}
		flushSync();
	}
	const submit = () => {
		$('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
		flushSync();
	};

	it('sends the change once, however often it is submitted, and shows that it runs', async () => {
		let done!: () => void;
		const change = vi.spyOn(api, 'changePassword').mockReturnValue(new Promise<void>((r) => (done = r)) as never);
		await showForm();
		fill('correct horse battery', 'battery staple horse');
		submit();
		submit();
		expect(change).toHaveBeenCalledTimes(1);
		expect(button().getAttribute('aria-busy')).toBe('true');
		expect(button().disabled).toBe(true);
		done();
		await vi.waitFor(() => expect($('[data-testid="password-done"]')).not.toBeNull());
		expect(button().getAttribute('aria-busy')).toBeNull();
		expect($('[role="alert"]')).toBeNull();
	});

	it.each([
		['password-current', '', 'battery staple horse', 'battery staple horse'],
		['password-new', 'correct horse battery', 'short', 'short'],
		['password-repeat', 'correct horse battery', 'battery staple horse', 'something else entirely']
	])('ties the error to %s and puts the cursor there', async (id, current, next, repeat) => {
		await showForm();
		fill(current, next, repeat);
		submit();
		const input = $<HTMLInputElement>(`#${id}`)!;
		await vi.waitFor(() => expect(document.activeElement).toBe(input));
		expect(input.getAttribute('aria-invalid')).toBe('true');
		const alert = $('[role="alert"]')!;
		expect(input.getAttribute('aria-describedby')!.split(' ')).toContain(alert.id);
		expect(document.querySelectorAll('[aria-invalid="true"]')).toHaveLength(1);
	});

	it('marks the old password when the server refuses it', async () => {
		vi.spyOn(api, 'changePassword').mockRejectedValue(new ApiError(403, 'wrong_password'));
		await showForm();
		fill('wrong wrong wrong', 'battery staple horse');
		submit();
		await vi.waitFor(() => expect(document.activeElement).toBe($('#password-current')));
		expect($('#password-current')!.getAttribute('aria-invalid')).toBe('true');
	});

	it('offers a retry instead of an endless placeholder when loading fails', async () => {
		const capabilities = vi.spyOn(api, 'capabilities').mockRejectedValue(new Error('offline'));
		show();
		await vi.waitFor(() => expect($('[data-testid="password-retry"]')).not.toBeNull());
		expect($('[data-testid="password-loading"]')).toBeNull();
		capabilities.mockResolvedValue({ password: true } as Awaited<ReturnType<typeof api.capabilities>>);
		$<HTMLButtonElement>('[data-testid="password-retry"]')!.click();
		await vi.waitFor(() => expect($('form')).not.toBeNull());
	});

	it.each([
		[false, null],
		[true, '/settings/admin-rules#admin-sign-in']
	])('says who can switch password sign-in on (operator: %s)', async (isAdmin, href) => {
		vi.spyOn(api, 'capabilities').mockResolvedValue({ password: false } as Awaited<ReturnType<typeof api.capabilities>>);
		show(isAdmin);
		await vi.waitFor(() => expect($('[data-testid="password-off"]')).not.toBeNull());
		expect($('[data-testid="password-off"]')!.textContent).toContain('wer Todolino betreibt');
		expect($('a')?.getAttribute('href') ?? null).toBe(href);
	});
});
