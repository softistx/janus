import { describe, expect, test } from 'bun:test';
import type { AuthorizationServer } from 'oauth4webapi';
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

	test('withUserinfo hands the claims back untouched when not enabled', () => {
		const tokens = { access_token: 'a', token_type: 'bearer' as const };
		expect(withUserinfo(undefined, setup, tokens, claims)).toBe(claims);
	});
});
