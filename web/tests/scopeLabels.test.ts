import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { de } from '../src/lib/i18n/de.js';
import { scopeList } from '../src/lib/oauth.js';

// Card 5DE65616 R5 K1: a right has one name everywhere. The request (ConsentPage.catalog) is the source; the result,
// the connection row and the protocol in the PWA must use the very same words.
const swift = readFileSync(new URL('../../Sources/TodoKit/OAuth/ConsentPage.swift', import.meta.url), 'utf8');
const catalog = [...swift.matchAll(/Entry\(scope: "([^"]+)", group: "[^"]+", label: "([^"]+)"/g)].map((m) => [m[1], m[2]] as const);

describe('scope labels', () => {
	it('reads the whole server catalog', () => {
		expect(catalog.length).toBeGreaterThanOrEqual(23);
	});
	it.each(catalog)('%s uses the label of the request', (scope, label) => {
		expect(de[`scope.${scope}` as keyof typeof de]).toBe(label);
	});
	it('lists names like the request: quoted, the last one joined with „und“', () => {
		expect(scopeList(['tasks:read', 'projects:read'])).toBe('„Deine Projekte lesen“ und „Aufgaben, Spalten und Planung lesen“');
		expect(scopeList(['agents:read', 'tasks:read', 'projects:read'])).toBe('„Deine Projekte lesen“, „Aufgaben, Spalten und Planung lesen“ und „Agentenstatus, Fortschritt und Rückfragen lesen“');
		expect(scopeList(['comments:write'])).toBe('„Kommentare und Rückfragen schreiben“');
		expect(scopeList([])).toBe('');
	});
});
