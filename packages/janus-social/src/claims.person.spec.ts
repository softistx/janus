import { describe, expect, test } from 'bun:test';
import type { IDToken } from 'oauth4webapi';
import { identityOf } from './claims';
import { connectionIdentity } from './connections/claims';

const base = { iss: 'https://idp.test', aud: 'c', sub: 's', exp: 1, iat: 1 };

describe('identityOf: given name, family name and locale', () => {
	test('carries the claims, trimmed', () => {
		const claims = {
			...base,
			given_name: ' Ada ',
			family_name: 'Lovelace',
			locale: 'fr-CA',
		} as IDToken;
		expect(identityOf(claims, false, 'the ID token')).toMatchObject({
			givenName: 'Ada',
			familyName: 'Lovelace',
			locale: 'fr-CA',
		});
	});

	test('leaves them out when absent, blank or not a string', () => {
		const claims = {
			...base,
			given_name: '   ',
			family_name: 4,
		} as unknown as IDToken;
		const identity = identityOf(claims, false, 'the ID token');
		expect('givenName' in identity).toBe(false);
		expect('familyName' in identity).toBe(false);
		expect('locale' in identity).toBe(false);
	});
});

describe('connectionIdentity: given name, family name and locale', () => {
	const connection = { domains: ['example.test'] };

	test('carries the claims', () => {
		const claims = {
			...base,
			given_name: 'Ada',
			family_name: 'Lovelace',
			locale: 'en',
		} as IDToken;
		expect(
			connectionIdentity(connection, claims, 'the ID token'),
		).toMatchObject({ givenName: 'Ada', familyName: 'Lovelace', locale: 'en' });
	});

	test('leaves them out when the token has none', () => {
		const identity = connectionIdentity(connection, base as IDToken, 'x');
		expect('givenName' in identity).toBe(false);
		expect('locale' in identity).toBe(false);
	});
});
