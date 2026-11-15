import { describe, expect, it } from 'bun:test';
import {
	challenge,
	clientId,
	query,
	redirectUri,
	refused,
	setup,
} from '../../test/flow';
import { parSetup, pushBody } from './par.fixtures';

describe('authorize when the server requires pushed requests', () => {
	const required = { pushedAuthorizationRequests: { required: true } };

	it('redirects invalid_request when there is no request_uri', async () => {
		const { oauth } = await parSetup(required);
		const error = (await refused(oauth.authorize(query()))) as {
			code: string;
			message: string;
			redirectTo: string;
		};
		expect(error.code).toBe('invalid_request');
		expect(error.message).toContain('pushed authorization request required');
		const url = new URL(error.redirectTo);
		expect(url.searchParams.get('error')).toBe('invalid_request');
		expect(url.searchParams.get('state')).toBe('xyz');
		expect(url.searchParams.get('iss')).toBe('https://id.example.test');
	});

	it('shows an over-long state instead of redirecting it', async () => {
		const { oauth } = await parSetup(required);
		expect(
			await refused(oauth.authorize(query({ state: 'x'.repeat(1025) }))),
		).toMatchObject({ code: 'invalid_request', redirectTo: undefined });
	});

	it('checks the client and the redirect URI first, shown not redirected', async () => {
		const { oauth } = await parSetup(required);
		expect(
			await refused(oauth.authorize(query({ client_id: 'nobody' }))),
		).toMatchObject({ code: 'invalid_client', redirectTo: undefined });
		expect(
			await refused(
				oauth.authorize(
					query({ redirect_uri: 'https://evil.example.test/cb' }),
				),
			),
		).toMatchObject({ code: 'invalid_request', redirectTo: undefined });
	});

	it('still accepts a pushed request', async () => {
		const { oauth } = await parSetup(required);
		const { requestUri } = await oauth.pushAuthorizationRequest(pushBody());
		const view = await oauth.authorize({
			client_id: clientId,
			request_uri: requestUri,
		});
		expect(view.client.id).toBe(clientId);
	});

	it('does not require it by default', async () => {
		const { oauth } = await parSetup();
		expect((await oauth.authorize(query())).client.id).toBe(clientId);
		expect(challenge).toBeString();
	});

	describe('a client that requires it', () => {
		const strict = (oauth: Awaited<ReturnType<typeof parSetup>>['oauth']) =>
			oauth.createClient({
				name: 'Strict',
				redirectUris: [redirectUri],
				requirePushedAuthorizationRequests: true,
			});

		it('redirects invalid_request without a request_uri, the server not requiring it', async () => {
			const { oauth } = await parSetup();
			const { client } = await strict(oauth);
			const error = (await refused(
				oauth.authorize(query({ client_id: client.id })),
			)) as { code: string; message: string; redirectTo: string };
			expect(error.code).toBe('invalid_request');
			expect(error.message).toContain('pushed authorization request required');
			expect(new URL(error.redirectTo).searchParams.get('state')).toBe('xyz');
		});

		it('checks its redirect URI first, shown not redirected', async () => {
			const { oauth } = await parSetup();
			const { client } = await strict(oauth);
			expect(
				await refused(
					oauth.authorize(
						query({
							client_id: client.id,
							redirect_uri: 'https://evil.example.test/cb',
						}),
					),
				),
			).toMatchObject({ code: 'invalid_request', redirectTo: undefined });
		});

		it('accepts its pushed request', async () => {
			const { oauth } = await parSetup();
			const { client } = await strict(oauth);
			const { requestUri } = await oauth.pushAuthorizationRequest(
				pushBody({ client_id: client.id }),
			);
			const view = await oauth.authorize({
				client_id: client.id,
				request_uri: requestUri,
			});
			expect(view.client.id).toBe(client.id);
		});

		it('leaves the other clients alone', async () => {
			const { oauth } = await parSetup();
			await strict(oauth);
			expect((await oauth.authorize(query())).client.id).toBe(clientId);
		});

		it('is refused at /authorize, redirected, when the server has pushed requests off', async () => {
			const { oauth, ready } = setup();
			await ready;
			const { client } = await strict(oauth);
			expect(
				await refused(oauth.authorize(query({ client_id: client.id }))),
			).toMatchObject({
				code: 'invalid_request',
				message:
					'this client requires pushed authorization requests, which this server does not offer',
			});
		});
	});
});
