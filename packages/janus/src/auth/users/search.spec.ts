import { describe, expect, it } from 'bun:test';
import { foldSearch, searchPattern } from './search';

describe('foldSearch', () => {
	it('drops accents and case, and spells out ligatures', () => {
		expect(foldSearch('Élodie ÇA')).toBe('elodie ca');
		expect(foldSearch('Cœur Æon Straße ﬁn')).toBe('coeur aeon strasse fin');
		expect(foldSearch('Łódź Øre')).toBe('lodz ore');
	});
});

describe('searchPattern', () => {
	const matches = (word: string, text: string) =>
		new RegExp(searchPattern(word)).test(text);

	it('matches the accented spellings of a folded word', () => {
		expect(matches('elodie', 'élodie dupont')).toBe(true);
		expect(matches('coeur', 'cœur')).toBe(true);
		expect(matches('coeur', 'coeur')).toBe(true);
		expect(matches('strasse', 'straße')).toBe(true);
		expect(matches('nguyen', 'nguyễn')).toBe(true);
		expect(matches('elodie', 'elodia')).toBe(false);
	});

	it('escapes what a pattern would read', () => {
		expect(matches('a.b', 'a.b')).toBe(true);
		expect(matches('a.b', 'axb')).toBe(false);
		expect(matches('(a+', '(a+')).toBe(true);
		expect(matches('a|b', 'a')).toBe(false);
	});
});
