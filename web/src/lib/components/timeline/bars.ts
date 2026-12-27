import type { BarState } from '#lib/timeline.js';

/**
 * How a bar looks, the same in the chart, the phone list and the key: finished grey with a tick, running filled by its
 * share, planned as an outline, late as a red outline.
 */
export function barTone(state: BarState, late: boolean, share: number | null): string {
	if (late) return 'border-destructive border-2 bg-transparent hover:bg-transparent';
	if (state === 'planned') return 'border-muted-foreground border-[1.5px] bg-transparent hover:bg-transparent';
	if (state === 'done') return 'bg-muted-foreground/70 hover:bg-muted-foreground/70';
	// Without a known share the running bar is filled as a whole: dark, so that it cannot be taken for a finished one.
	return share === null ? 'bg-foreground hover:bg-foreground' : 'bg-foreground/15 hover:bg-foreground/15';
}
export const shareTone = (late: boolean): string => (late ? 'bg-destructive' : 'bg-foreground');
