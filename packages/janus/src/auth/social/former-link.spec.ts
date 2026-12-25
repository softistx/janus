import { describe, expect, it } from 'bun:test';
import { isFormerLink } from './former-link';

const at = new Date(Date.UTC(2026, 10, 4));
const invalid = new Date(Number.NaN);

describe('isFormerLink', () => {
	it.each([
		['the link date is invalid', invalid, at],
		["the user's date is invalid", at, invalid],
	])('fails closed when %s', (_, createdAt, socialLinksSince) => {
		expect(isFormerLink({ createdAt }, { socialLinksSince })).toBe(true);
	});

	it('trusts every link of a user without the field', () => {
		expect(isFormerLink({ createdAt: invalid }, {})).toBe(false);
	});
});
