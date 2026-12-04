import { describe, expect, it } from 'vitest';
import { quotedList } from '../src/lib/forYou';
import { t } from '../src/lib/i18n/index';

// Card 5DE65616 V2 (Lino 4.12.: „Keine Sperrliste, du streichst im Antrag“): struck projects are named in a sentence.
describe('striking projects in a connection request', () => {
	it('quotes and joins the names like a sentence', () => {
		expect(quotedList([])).toBe('');
		expect(quotedList(['Kubus-Org'])).toBe('„Kubus-Org“');
		expect(quotedList(['A', 'B'])).toBe('„A“ und „B“');
		expect(quotedList(['A', 'B', 'C'])).toBe('„A“, „B“ und „C“');
	});
	it('says before the tap what the connection will not get, and afterwards what was struck', () => {
		expect(t('confirm.projects.without', { names: quotedList(['Kubus-Org']) })).toBe('Die Verbindung bekommt „Kubus-Org“ nicht.');
		expect(t('confirm.done.struck', { names: quotedList(['A', 'B']) })).toBe('Von dir gestrichen: „A“ und „B“.');
	});
});
