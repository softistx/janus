import { describe, expect, it } from 'bun:test';
import { clientId, query, refused, resource } from '../../test/flow';
import { hashOAuthSecret } from '../secrets';
import { confidentialCredentials, parSetup, pushBody } from './par.fixtures';

const PREFIX = 'urn:ietf:params:oauth:request_uri:';

describe('pushAuthorizationRequest', () => {
	it('stores the request under the hash of its secret and answers the request_uri', async () => {
		const { oauth, store, clock } = await parSetup();
		const pushed = await oauth.pushAuthorizationRequest(pushBody());
		expect(pushed.requestUri.startsWith(PREFIX)).toBe(true);
		expect(pushed.expiresIn).toBe(60);
		const secret = pushed.requestUri.slice(PREFIX.length);
		const record = await store.findAuthorizationRequest(
			`par:${hashOAuthSecret(secret)}`,
		);
		expect(record).toMatchObject({
			clientId,
			resource,
			scopes: ['read', 'write'],
			state: 'xyz',
		});
		expect(record?.expiresAt.getTime()).toBe(clock.now().getTime() + 60_000);
		expect(await store.findAuthorizationRequest(secret)).toBeNull();
	});

	it('takes the lifetime from lifetimes.pushedRequest', async () => {
		const { oauth } = await parSetup({ lifetimes: { pushedRequest: '90s' } });
		expect((await oauth.pushAuthorizationRequest(pushBody())).expiresIn).toBe(
			90,
		);
	});

	it('mints a different request_uri each time', async () => {
		const { oauth } = await parSetup();
		const first = await oauth.pushAuthorizationRequest(pushBody());
		const second = await oauth.pushAuthorizationRequest(pushBody());
		expect(first.requestUri).not.toBe(second.requestUri);
	});

	it('is refused when PAR is off', async () => {
		const { oauth, ready } = (await import('../../test/flow')).setup();
		await ready;
		expect(
			await refused(oauth.pushAuthorizationRequest(pushBody())),
		).toMatchObject({ code: 'invalid_request' });
	});

	it('authenticates a confidential client with its Basic credentials', async () => {
		const { oauth } = await parSetup();
		const body = query({ client_id: undefined });
		expect(
			(await oauth.pushAuthorizationRequest(body, confidentialCredentials))
				.requestUri,
		).toContain(PREFIX);
		expect(
			await refused(
				oauth.pushAuthorizationRequest(body, {
					...confidentialCredentials,
					clientSecret: 'wrong',
				}),
			),
		).toMatchObject({ code: 'invalid_client', status: 401 });
		// A confidential client that names itself in the body only is not authenticated.
		expect(
			await refused(
				oauth.pushAuthorizationRequest({
					...body,
					client_id: confidentialCredentials.clientId,
				}),
			),
		).toMatchObject({ code: 'invalid_client' });
	});

	it('refuses a public client that sends a secret or a Basic header', async () => {
		const { oauth } = await parSetup();
		expect(
			await refused(
				oauth.pushAuthorizationRequest(pushBody({ client_secret: 'x' })),
			),
		).toMatchObject({ code: 'invalid_client' });
		expect(
			await refused(
				oauth.pushAuthorizationRequest(pushBody(), {
					clientId,
					clientSecret: 'x',
				}),
			),
		).toMatchObject({ code: 'invalid_client', status: 401 });
	});

	it('refuses an unknown public client', async () => {
		const { oauth } = await parSetup();
		expect(
			await refused(
				oauth.pushAuthorizationRequest(pushBody({ client_id: 'nobody' })),
			),
		).toMatchObject({ code: 'invalid_client' });
	});

	it('refuses a request_uri in the body', async () => {
		const { oauth } = await parSetup();
		expect(
			await refused(
				oauth.pushAuthorizationRequest(
					pushBody({ request_uri: `${PREFIX}abc` }),
				),
			),
		).toMatchObject({ code: 'invalid_request' });
	});

	it('answers every error plain, never redirected', async () => {
		const { oauth } = await parSetup();
		const cases: Array<[Record<string, string | undefined>, string]> = [
			[{ redirect_uri: 'https://evil.example.test/cb' }, 'invalid_request'],
			[{ code_challenge: undefined }, 'invalid_request'],
			[{ code_challenge_method: 'plain' }, 'invalid_request'],
			[{ response_type: 'token' }, 'unsupported_response_type'],
			[{ scope: 'admin' }, 'invalid_scope'],
			[{ resource: 'https://nowhere.example.test' }, 'invalid_target'],
		];
		for (const [overrides, code] of cases) {
			const error = await refused(
				oauth.pushAuthorizationRequest(pushBody(overrides)),
			);
			expect(error).toMatchObject({ code, redirectTo: undefined });
		}
	});

	it('refuses a client that may not use the authorization code grant, plain', async () => {
		const { oauth, store, clock } = await parSetup();
		await store.upsertClient({
			id: 'refresh-only',
			name: 'No code',
			redirectUris: ['https://client.example.test/callback'],
			source: 'registered',
			createdAt: clock.now(),
			expiresAt: null,
			grantTypes: ['refresh_token'],
		});
		expect(
			await refused(
				oauth.pushAuthorizationRequest(pushBody({ client_id: 'refresh-only' })),
			),
		).toMatchObject({ code: 'unauthorized_client', redirectTo: undefined });
	});

	it('keeps the nonce when one is pushed', async () => {
		const { oauth, store } = await parSetup();
		const pushed = await oauth.pushAuthorizationRequest(
			pushBody({ nonce: 'n-1' }),
		);
		const record = await store.findAuthorizationRequest(
			`par:${hashOAuthSecret(pushed.requestUri.slice(PREFIX.length))}`,
		);
		expect(record?.nonce).toBe('n-1');
	});
});
