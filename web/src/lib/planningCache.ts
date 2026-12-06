import type { PlanningTask } from './api.js';

/**
 * The last answer of each planning list ("Heute", "Anstehend", "Als Nächstes"). A list seen before is shown at once when it
 * is opened again and the fresh answer replaces it in the background (card 0923C344): without this every switch emptied the
 * page and waited a full round trip, the "Denksekunde".
 */
const lists = new Map<string, PlanningTask[]>();

export const seenPlanning = (mode: string): PlanningTask[] | undefined => lists.get(mode);
export const rememberPlanning = (mode: string, items: PlanningTask[]): void => void lists.set(mode, items);
/** Another account (or a sign-out) must never see the lists of the previous one. */
export const forgetPlanning = (): void => lists.clear();
