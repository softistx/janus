import { describe, expect, it } from 'bun:test';
import {
	ada,
	challenge,
	clientId,
	confidentialId,
	query,
	redirectUri,
	refused,
	resource,
} from '../../test/flow';
import { hashOAuthSecret } from '../secrets';
import { REQUEST_URI_PREFIX } from './par/request-uri';
import { parSetup, pushBody } from './par.fixtures';

const redeem = (
	requestUri: string,
	extra: Record<string, string | undefined> = {},
) => ({ client_id: clientId, request_uri: requestUri, ...extra });

describe('authorize with a request_uri', () => {
	it('redeems a pushed request into a normal pending request', async () => {
		const { oauth, clock } = await parSetup();
		const { requestUri } = await oauth.pushAuthorizationRequest(pushBody());
		const view = await oauth.authorize(redeem(requestUri));
		expect(view).toMatchObject({
			client: { id: clientId },
			resource,
			scopes: ['read', 'write'],
			redirectUri,
		});
		expect(view.requestId.startsWith('par:')).toBe(false);
		expect(view.expiresAt.getTime() - clock.now().getTime()).toBe(10 * 60_000);
		expect(await oauth.request(view.requestId)).toEqual(view);
	});

	it('dates the pending request from the redemption, not from the push', async () => {
		const { oauth, clock } = await parSetup();
		const { requestUri } = await oauth.pushAuthorizationRequest(pushBody());
		const pushedAt = clock.now();
		clock.advance(30_000);
		const view = await oauth.authorize(redeem(requestUri));
		expect(view.createdAt).toEqual(clock.now());
		expect(view.createdAt.getTime() - pushedAt.getTime()).toBe(30_000);
		clock.advance(5_000);
		expect((await oauth.request(view.requestId))?.createdAt).toEqual(
			view.createdAt,
		);
	});

	it('runs through approve with the pushed state', async () => {
		const { oauth, auth } = await parSetup();
		const user = await auth.create(ada);
		const { requestUri } = await oauth.pushAuthorizationRequest(pushBody());
		const view = await oauth.authorize(redeem(requestUri));
		const approved = await oauth.approve(user, view.requestId);
		const url = new URL(approved.redirectTo);
		expect(url.searchParams.get('state')).toBe('xyz');
		expect(url.searchParams.get('code')).not.toBeNull();
	});

	it('works once only', async () => {
		const { oauth } = await parSetup();
		const { requestUri } = await oauth.pushAuthorizationRequest(pushBody());
		await oauth.authorize(redeem(requestUri));
		expect(await refused(oauth.authorize(redeem(requestUri)))).toMatchObject({
			code: 'invalid_request_uri',
			redirectTo: undefined,
		});
	});

	it('ignores every other parameter', async () => {
		const { oauth } = await parSetup();
		const { requestUri } = await oauth.pushAuthorizationRequest(pushBody());
		const view = await oauth.authorize(
			redeem(requestUri, {
				redirect_uri: 'https://evil.example.test/cb',
				scope: 'admin',
				resource: 'https://nowhere.example.test',
				code_challenge: `${challenge.slice(1)}x`,
				state: 'other',
			}),
		);
		expect(view).toMatchObject({ resource, redirectUri });
		expect(view.scopes).toEqual(['read', 'write']);
	});

	it('requires a matching client_id', async () => {
		const { oauth } = await parSetup();
		const { requestUri } = await oauth.pushAuthorizationRequest(pushBody());
		expect(
			await refused(oauth.authorize({ request_uri: requestUri })),
		).toMatchObject({ code: 'invalid_request', redirectTo: undefined });
		expect(
			await refused(
				oauth.authorize(redeem(requestUri, { client_id: confidentialId })),
			),
		).toMatchObject({ code: 'invalid_request_uri' });
		// A wrong client does not burn the request.
		expect((await oauth.authorize(redeem(requestUri))).client.id).toBe(
			clientId,
		);
	});

	it('refuses an unknown, malformed or empty request_uri', async () => {
		const { oauth } = await parSetup();
		for (const uri of [
			'urn:ietf:params:oauth:request_uri:nope',
			'urn:ietf:params:oauth:request_uri:',
			'https://client.example.test/request.jwt',
			'garbage',
		]) {
			expect(await refused(oauth.authorize(redeem(uri)))).toMatchObject({
				code: 'invalid_request_uri',
				redirectTo: undefined,
			});
		}
	});

	it('refuses a lapsed request_uri', async () => {
		const { oauth, clock } = await parSetup();
		const { requestUri } = await oauth.pushAuthorizationRequest(pushBody());
		clock.advance(61_000);
		expect(await refused(oauth.authorize(redeem(requestUri)))).toMatchObject({
			code: 'invalid_request_uri',
		});
	});

	it('refuses, without consuming, when the redirect URI is no longer registered', async () => {
		const { oauth, store, clock } = await parSetup();
		const { requestUri } = await oauth.pushAuthorizationRequest(pushBody());
		const client = await store.findClient(clientId);
		if (client === null) throw new Error('no client');
		await store.upsertClient({
			...client,
			redirectUris: ['https://client.example.test/other'],
		});
		expect(await refused(oauth.authorize(redeem(requestUri)))).toMatchObject({
			code: 'invalid_request_uri',
			redirectTo: undefined,
		});
		// Registered again: the request was not burnt by the refusal.
		await store.upsertClient({ ...client, createdAt: clock.now() });
		expect((await oauth.authorize(redeem(requestUri))).redirectUri).toBe(
			redirectUri,
		);
	});

	it('refuses a pushed id presented as a pending request', async () => {
		const { oauth } = await parSetup();
		const { requestUri } = await oauth.pushAuthorizationRequest(pushBody());
		const id = `par:${hashOAuthSecret(requestUri.slice(REQUEST_URI_PREFIX.length))}`;
		expect(await oauth.request(id)).toBeNull();
		expect(await refused(oauth.approve({ id: 'user-1' }, id))).toMatchObject({
			code: 'invalid_request',
		});
		expect(await refused(oauth.deny(id))).toMatchObject({
			code: 'invalid_request',
		});
		// It is still redeemable: the refusals did not consume it.
		expect((await oauth.authorize(redeem(requestUri))).client.id).toBe(
			clientId,
		);
	});

	it('is refused when PAR is off', async () => {
		const { oauth, ready } = (await import('../../test/flow')).setup();
		await ready;
		expect(
			await refused(oauth.authorize(query({ request_uri: 'urn:x' }))),
		).toMatchObject({ code: 'invalid_request_uri', redirectTo: undefined });
	});

	it('refuses a pushed request whose client was deleted, without consuming it', async () => {
		const { oauth, store } = await parSetup();
		const { requestUri } = await oauth.pushAuthorizationRequest(pushBody());
		await store.deleteClient(clientId);
		expect(await refused(oauth.authorize(redeem(requestUri)))).toMatchObject({
			code: 'invalid_request_uri',
			redirectTo: undefined,
		});
		expect(
			await store.findAuthorizationRequest(
				`par:${hashOAuthSecret(requestUri.slice(REQUEST_URI_PREFIX.length))}`,
			),
		).not.toBeNull();
	});
});
