import { EMPTY_FILTER, QUERY_KEYS, filterFromQuery, filterToQuery, isActive, type OverviewFilter } from './overviewFilter.js';
import { parseRoute, type Route } from './routing.js';

/**
 * The filter of each project's tab "Überblick", kept while the app runs (signing out drops it) and written into the address
 * (`?who=…&status=…`), which is what survives a reload and what a shared link carries. The address wins: opening or going
 * back to an address takes the filter from it (`fromRoute`).
 */
class OverviewFilters {
	private byProject = $state<Record<string, OverviewFilter>>({});

	of(projectID: string | undefined): OverviewFilter {
		return (projectID && this.byProject[projectID]) || EMPTY_FILTER;
	}

	/** Query string of the project's filter for the route builder; empty without a filter. */
	query(projectID: string | null | undefined): string | undefined {
		const f = projectID ? this.byProject[projectID] : undefined;
		return f && isActive(f) ? filterToQuery(f).toString() : undefined;
	}

	/** Changes the filter and rewrites the address (no history entry per change). */
	set(projectID: string, f: OverviewFilter): void {
		if (isActive(f)) this.byProject[projectID] = f;
		else delete this.byProject[projectID];
		const here = parseRoute(location.pathname, location.search, location.hash);
		if (here.view !== 'project' || here.projectID !== projectID || here.sub !== 'overview') return;
		const url = new URL(location.href);
		for (const key of QUERY_KEYS) url.searchParams.delete(key);
		for (const [key, value] of filterToQuery(f)) url.searchParams.set(key, value);
		const next = url.pathname + url.search.replace(/%3A/gi, ':') + url.hash;
		if (next !== location.pathname + location.search + location.hash) history.replaceState(history.state, '', next);
	}

	/** A route was applied (page load, back/forward, link): the overview of its project shows the filter of the address. */
	fromRoute(r: Route): void {
		if (r.view !== 'project' || !r.projectID || r.sub !== 'overview') return;
		const f = r.overviewFilter ? filterFromQuery(new URLSearchParams(r.overviewFilter)) : EMPTY_FILTER;
		if (isActive(f)) this.byProject[r.projectID] = f;
		else delete this.byProject[r.projectID];
	}

	reset(): void {
		this.byProject = {};
	}
}

export const overviewFilters = new OverviewFilters();
