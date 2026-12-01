import { describe, expect, it } from 'bun:test';
import {
	ada,
	clientId,
	codeOf,
	issuer,
	query,
	refused,
	resource,
	setup,
	tokenRequest,
} from '../../test/flow';
import { hashOAuthSecret } from '../secrets';
import {
	type OAuthTokenResponseContext,
	STANDARD_TOKEN_FIELDS,
} from './token-response';

type Options = Parameters<typeof setup>[0];

/** Approves a code for `ada`, optionally with an OpenID decision. */
async function approved(
	options: Options,
	extra: {
		nonce?: string;
		decision?: Parameters<ReturnType<typeof setup>['oauth']['approve']>[2];
	} = {},
) {
	const env = setup(options);
	await env.ready;
	const user = await env.auth.create(ada);
	const { requestId } = await env.oauth.authorize(
		query({ nonce: extra.nonce }),
	);
	const { redirectTo } = await env.oauth.approve(
		user,
		requestId,
		extra.decision,
	);
	return { ...env, user, code: codeOf(redirectTo) };
}

describe('tokenResponse hook', () => {
	it('adds its fields next to the standard ones', async () => {
		const { oauth, code } = await approved({
			tokenResponse: () => ({ id_token: 'a.b.c', extra: 1 }),
		});
		const tokens = await oauth.exchange(tokenRequest(code));
		expect(tokens).toMatchObject({ id_token: 'a.b.c', extra: 1 });
		for (const field of STANDARD_TOKEN_FIELDS) {
			// authorization_details is answered only for a token that holds some.
			if (field === 'authorization_details') continue;
			expect(tokens).toHaveProperty(field);
		}
		expect(tokens.token_type).toBe('Bearer');
	});

	it('is given data: tokens, client, user, scopes, resource, grant and the OpenID fields', async () => {
		const seen: OAuthTokenResponseContext[] = [];
		const authTime = new Date(Date.UTC(2026, 10, 3, 11));
		const { oauth, code, user, clock } = await approved(
			{
				tokenResponse: async (context) => {
					seen.push(context);
				},
			},
			{
				nonce: 'n-0S6',
				decision: {
					scopes: ['read'],
					authTime,
					amr: ['pwd', 'otp'],
					acr: 'mfa',
					sid: 'ses_1',
				},
			},
		);
		const tokens = await oauth.exchange(tokenRequest(code));
		expect(seen).toHaveLength(1);
		expect(seen[0]).toMatchObject({
			grantType: 'authorization_code',
			tokens: {
				accessToken: tokens.access_token,
				refreshToken: tokens.refresh_token,
				expiresIn: 3600,
				scope: 'read',
			},
			client: { id: clientId, name: 'Example client' },
			user: { id: user.id },
			scopes: ['read'],
			resource,
			grant: { userId: user.id, clientId, resource },
			issuedAt: clock.now(),
			nonce: 'n-0S6',
			authTime,
			amr: ['pwd', 'otp'],
			acr: 'mfa',
			sid: 'ses_1',
		});
		expect(JSON.stringify(seen[0]?.client)).not.toContain('secretHash');
	});

	it('is called on a refresh, with what the refresh token carries', async () => {
		const seen: OAuthTokenResponseContext[] = [];
		const authTime = new Date(Date.UTC(2026, 10, 3, 11));
		const { oauth, code } = await approved(
			{
				tokenResponse: (context) => {
					seen.push(context);
					return { id_token: `for-${context.grantType}` };
				},
			},
			{
				nonce: 'n1',
				decision: { authTime, amr: ['pwd'], acr: 'pw', sid: 'ses_1' },
			},
		);
		const first = await oauth.exchange(tokenRequest(code));
		const next = await oauth.exchange({
			grant_type: 'refresh_token',
			refresh_token: first.refresh_token,
			client_id: clientId,
		});
		expect(next['id_token']).toBe('for-refresh_token');
		expect(seen[1]).toMatchObject({
			grantType: 'refresh_token',
			authTime,
			amr: ['pwd'],
			acr: 'pw',
			sid: 'ses_1',
			tokens: { accessToken: next.access_token },
		});
	});

	for (const field of STANDARD_TOKEN_FIELDS) {
		it(`cannot override ${field}: it rejects with a TypeError and no token is stored`, async () => {
			const { oauth, store, code } = await approved({
				tokenResponse: () => ({ [field]: 'forged' }),
			});
			const error = await refused(oauth.exchange(tokenRequest(code)));
			expect(error).toBeInstanceOf(TypeError);
			expect((error as TypeError).message).toContain(`"${field}"`);
			expect(await store.findAccessToken(hashOAuthSecret('forged'))).toBeNull();
		});
	}

	it('rejects when the hook throws, and stores no token (a refresh token stays usable)', async () => {
		let fail = false;
		const down = new Error('hook down');
		const { oauth, code } = await approved({
			tokenResponse: () => {
				if (fail) throw down;
				return undefined;
			},
		});
		const first = await oauth.exchange(tokenRequest(code));
		fail = true;
		const refresh = {
			grant_type: 'refresh_token',
			refresh_token: first.refresh_token,
			client_id: clientId,
		};
		expect(await refused(oauth.exchange(refresh))).toBe(down);
		fail = false;
		await expect(oauth.exchange(refresh)).resolves.toBeDefined();
	});

	it('refuses a hook that returns something other than an object', async () => {
		for (const bad of ['text', 3, ['a'], null]) {
			const { oauth, code } = await approved({
				tokenResponse: (() => bad) as never,
			});
			expect(await refused(oauth.exchange(tokenRequest(code)))).toBeInstanceOf(
				TypeError,
			);
		}
	});

	it('gives the hook a copy of the grant, never the store record', async () => {
		const { oauth, store, code, user } = await approved({
			tokenResponse: ({ grant }) => {
				(grant.scopes as string[]).push('forged');
				(grant as { resource: string }).resource = 'forged';
				grant.createdAt.setTime(0);
				return undefined;
			},
		});
		const stored = await store.findUserGrant(user.id, clientId, resource);
		if (stored === null) throw new Error('no grant');
		store.findGrant = async () => stored;
		const before = JSON.stringify(stored);
		await oauth.exchange(tokenRequest(code));
		expect(JSON.stringify(stored)).toBe(before);
	});

	it('is given the server issuer', async () => {
		const seen: string[] = [];
		const { oauth, code } = await approved({
			tokenResponse: (context) => {
				seen.push(context.issuer);
				return undefined;
			},
		});
		await oauth.exchange(tokenRequest(code));
		expect(seen).toEqual([issuer]);
	});

	it('must be a function, checked at wiring', () => {
		expect(() => setup({ tokenResponse: 'id_token' as never })).toThrow(
			new TypeError('createOAuthServer: tokenResponse must be a function'),
		);
	});
});
