import type { Component } from 'svelte';
import type { Area } from '#lib/areas.js';
import LayoutDashboard from '@lucide/svelte/icons/layout-dashboard';
import Radio from '@lucide/svelte/icons/radio';
import Check from '@lucide/svelte/icons/check';
import Folder from '@lucide/svelte/icons/folder';
import Star from '@lucide/svelte/icons/star';
import ChartGantt from '@lucide/svelte/icons/chart-gantt';
import Search from '@lucide/svelte/icons/search';

type Icon = Component<{ class?: string; 'aria-hidden'?: 'true' | boolean }>;

/** One icon per area in the sidebar (the phone bar has its own solid symbols, DockGlyph.svelte). */
export const AREA_ICONS: Record<Area, Icon> = { home: LayoutDashboard, forYou: Star, now: Radio, tasks: Check, projects: Folder, timeline: ChartGantt, search: Search };
