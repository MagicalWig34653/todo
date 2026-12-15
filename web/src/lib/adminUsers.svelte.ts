import { adminSettings, sortUsers, type AdminUser } from './adminSettings.js';

/** One account list for every panel on "Verwaltung": locking or anonymizing in one panel shows in the others at once. */
export const adminUsers = $state({ list: [] as AdminUser[] });

/** The only way to load it, so the order never depends on which panel's answer arrives last. */
export async function loadAdminUsers(): Promise<void> {
	adminUsers.list = sortUsers(await adminSettings.users());
}
