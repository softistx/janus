import { describe, expect, test } from 'bun:test';
import { passedPreheader } from './preheader';

describe('passedPreheader', () => {
	test('collapses white space to one line', () => {
		expect(passedPreheader('m', { preheader: 'a\n\n b' })).toBe('a b');
	});

	test('is undefined when none was passed', () => {
		expect(passedPreheader('m', undefined)).toBeUndefined();
		expect(passedPreheader('m', {})).toBeUndefined();
	});
});
