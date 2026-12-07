import type { AdminUser } from './adminSettings.js';

/** One account list for every panel on "Verwaltung": locking or anonymizing in one panel shows in the others at once. */
export const adminUsers = $state({ list: [] as AdminUser[] });
