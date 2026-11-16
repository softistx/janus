import { describe, expect, it } from 'bun:test';
import {
	ada,
	codeOf,
	query,
	refreshOf,
	refused,
	setup,
	tokenRequest,
} from '../../test/flow';
import { OAuthError } from './errors';
import {
	callback,
	clientDocument,
	clientUrl,
	transport,
	withDocuments,
} from './registration.fixtures';

describe('tokenResponse hook: a metadata document client whose stored record is gone', () => {
	let broken = false;
	async function metadataFlow() {
		broken = false;
		const t = transport(() =>
			broken
				? new Response('nope', { status: 500 })
				: new Response(JSON.stringify(clientDocument), {
						headers: { 'content-type': 'application/json' },
					}),
		);
		const env = setup({
			registration: withDocuments(t),
			tokenResponse: (context) => ({ id_token: `for-${context.client.id}` }),
		});
		await env.ready;
		const user = await env.auth.create(ada);
		const { requestId } = await env.oauth.authorize(
			query({ client_id: clientUrl, redirect_uri: callback }),
		);
		const { redirectTo } = await env.oauth.approve(user, requestId);
		const request = tokenRequest(codeOf(redirectTo), {
			client_id: clientUrl,
			redirect_uri: callback,
		});
		return { ...env, t, request };
	}

	it('still exchanges its code, the document being fetched again', async () => {
		const { oauth, store, t, request } = await metadataFlow();
		await store.deleteClient(clientUrl);
		const tokens = await oauth.exchange(request);
		expect(tokens['id_token']).toBe(`for-${clientUrl}`);
		// No client record left: the refresh token is still issued.
		expect(refreshOf(tokens)).toBeString();
		// One fetch at authorize, one in the hook.
		expect(t.calls).toHaveLength(2);
	});

	it('still refreshes after the record expired and was swept', async () => {
		const { oauth, store, request } = await metadataFlow();
		const first = await oauth.exchange(request);
		await store.deleteClient(clientUrl);
		const next = await oauth.exchange({
			grant_type: 'refresh_token',
			refresh_token: first.refresh_token,
			client_id: clientUrl,
		});
		expect(next['id_token']).toBe(`for-${clientUrl}`);
	});

	it('answers invalid_client when the document can no longer be fetched', async () => {
		const { oauth, store, request } = await metadataFlow();
		await store.deleteClient(clientUrl);
		broken = true;
		const error = await refused(oauth.exchange(request));
		expect(error).toBeInstanceOf(OAuthError);
		expect((error as OAuthError).code).toBe('invalid_client');
	});
});
