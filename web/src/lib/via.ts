import type { Channel } from './api.js';
import { t } from './i18n/index.js';

/** Label of the agent symbol (ADR 0046): only `mcp` gets one; `null` for the person's channels and unknown ones. */
export function viaLabel(via: Channel | null | undefined, name: string | null | undefined, kind: 'created' | 'event'): string | null {
	if (via !== 'mcp') return null;
	const connection = name?.trim();
	return connection ? t(`via.${kind}Named`, { name: connection }) : t(`via.${kind}`);
}
