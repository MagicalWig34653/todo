import type { Component } from 'svelte';
import type { Area } from '#lib/areas.js';
import LayoutDashboard from '@lucide/svelte/icons/layout-dashboard';
import Radio from '@lucide/svelte/icons/radio';
import Sparkles from '@lucide/svelte/icons/sparkles';
import SquareCheck from '@lucide/svelte/icons/square-check';
import FolderTree from '@lucide/svelte/icons/folder-tree';
import Search from '@lucide/svelte/icons/search';

type Icon = Component<{ class?: string; 'aria-hidden'?: 'true' | boolean }>;

/** One icon per area, shared by the sidebar and the phone tab bar. */
export const AREA_ICONS: Record<Area, Icon> = { home: LayoutDashboard, forYou: Sparkles, now: Radio, tasks: SquareCheck, projects: FolderTree, search: Search };
