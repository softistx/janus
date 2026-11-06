import { describe, expect, it } from 'bun:test';
import { ada } from './consent.fixtures';
import type { OAuthError } from './errors';
import {
	codeOf,
	query,
	redirectUri,
	refused,
	setup,
	tokenRequest,
} from './flow.fixtures';
import {
	callback,
	clientUrl,
	transport,
	withDocuments,
} from './registration.fixtures';

describe('Client ID Metadata Documents', () => {
	it('are off unless asked for: a URL client_id is an unknown client', async () => {
		const { oauth } = setup();
		const error = await refused(
			oauth.authorize(query({ client_id: clientUrl, redirect_uri: callback })),
		);
		expect(error).toMatchObject({ code: 'invalid_client' });
		expect((error as OAuthError).redirectTo).toBeUndefined();
	});

	it('fetch the document on authorize, and run the flow with that client', async () => {
		const t = transport();
		const { oauth, auth, store, ready } = setup({
			registration: withDocuments(t),
		});
		await ready;
		expect(oauth.registration.metadataDocuments).toBe(true);
		const user = await auth.create(ada);

		const authorized = await oauth.authorize(
			query({ client_id: clientUrl, redirect_uri: callback }),
		);
		expect(authorized.client).toEqual({
			id: clientUrl,
			name: 'Document client',
		});
		expect(t.calls).toEqual([clientUrl]);
		expect(await store.findClient(clientUrl)).toMatchObject({
			source: 'metadata',
			redirectUris: [callback],
		});

		const { redirectTo } = await oauth.approve(user, authorized.requestId);
		const tokens = await oauth.exchangeCode(
			tokenRequest(codeOf(redirectTo), {
				client_id: clientUrl,
				redirect_uri: callback,
			}),
		);
		expect(tokens.token_type).toBe('Bearer');
		expect(t.calls).toHaveLength(1); // consent and exchange read the stored client
	});

	it('use a redirect URI the document does not list: refused, not redirected', async () => {
		const t = transport();
		const { oauth } = setup({ registration: withDocuments(t) });
		const error = await refused(
			oauth.authorize(
				query({
					client_id: clientUrl,
					redirect_uri: 'https://app.example/other',
				}),
			),
		);
		expect(error).toMatchObject({ code: 'invalid_request' });
		expect((error as OAuthError).redirectTo).toBeUndefined();
	});

	it('share one fetch between concurrent authorizations of the same client', async () => {
		const t = transport();
		const { oauth } = setup({ registration: withDocuments(t) });
		const ask = () =>
			oauth.authorize(query({ client_id: clientUrl, redirect_uri: callback }));
		await Promise.all([ask(), ask(), ask()]);
		expect(t.calls).toHaveLength(1);
	});

	it('leave a registered client alone, even when its id looks like a URL', async () => {
		const t = transport();
		const { oauth, store, clock } = setup({ registration: withDocuments(t) });
		await store.upsertClient({
			id: clientUrl,
			name: 'Registered by hand',
			redirectUris: [redirectUri],
			source: 'registered',
			createdAt: clock.now(),
			expiresAt: null,
		});
		const view = await oauth.authorize(query({ client_id: clientUrl }));
		expect(view.client.name).toBe('Registered by hand');
		expect(t.calls).toHaveLength(0);
	});

	it('are not served from the store once the feature is off', async () => {
		const t = transport();
		const first = setup({ registration: withDocuments(t) });
		await first.oauth.authorize(
			query({ client_id: clientUrl, redirect_uri: callback }),
		);
		const off = setup();
		await off.store.upsertClient(
			(await first.store.findClient(clientUrl)) as never,
		);
		expect(
			await refused(
				off.oauth.authorize(
					query({ client_id: clientUrl, redirect_uri: callback }),
				),
			),
		).toMatchObject({ code: 'invalid_client' });
	});
});
