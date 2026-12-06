import { describe, expect, test } from 'bun:test';
import { type AuthorizationServer, customFetch } from 'oauth4webapi';
import { fillFromUserinfo, withUserinfo } from './userinfo';

const NAMES = {
	email: 'email',
	emailVerified: 'email_verified',
	name: 'name',
	picture: 'picture',
};
const setup = {
	server: {
		issuer: 'https://idp.test',
		userinfo_endpoint: 'https://idp.test/u',
	} as AuthorizationServer,
	http: { signal: () => new AbortController().signal },
	clientId: 'c',
};
const claims = { iss: 'https://idp.test', aud: 'c', sub: 's', exp: 1, iat: 1 };

describe('fillFromUserinfo', () => {
	test('refuses a DPoP-bound access token before any request', async () => {
		const tokens = { access_token: 'a', token_type: 'dpop' as const };
		const error = await fillFromUserinfo(setup, tokens, claims, NAMES).catch(
			(failure: unknown) => failure as { code: string; reason: string },
		);
		expect(error).toMatchObject({ code: 'PROVIDER_ERROR', reason: 'refused' });
	});

	test('reads only the mapped claims from the answer', async () => {
		const tokens = { access_token: 'a', token_type: 'bearer' as const };
		const http = {
			signal: () => new AbortController().signal,
			[customFetch]: async () =>
				Response.json({ sub: 's', phone_number: '+1555', name: 'Ada' }),
		};
		const filled = await fillFromUserinfo(
			{ ...setup, http },
			tokens,
			claims,
			NAMES,
		);
		expect(filled['phone_number']).toBeUndefined();
		expect(filled['name']).toBe('Ada');
	});

	test('fills given name, family name and locale the ID token lacks', async () => {
		const tokens = { access_token: 'a', token_type: 'bearer' as const };
		const http = {
			signal: () => new AbortController().signal,
			[customFetch]: async () =>
				Response.json({
					sub: 's',
					given_name: 'Ada',
					family_name: 'Lovelace',
					locale: 'fr',
				}),
		};
		const filled = await fillFromUserinfo(
			{ ...setup, http },
			tokens,
			{ ...claims, locale: 'en' },
			NAMES,
		);
		expect(filled['given_name']).toBe('Ada');
		expect(filled['family_name']).toBe('Lovelace');
		expect(filled['locale']).toBe('en');
	});

	test('withUserinfo hands the claims back untouched when not enabled', () => {
		const tokens = { access_token: 'a', token_type: 'bearer' as const };
		expect(withUserinfo(undefined, setup, tokens, claims)).toBe(claims);
	});
});
