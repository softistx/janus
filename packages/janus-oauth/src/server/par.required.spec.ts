import { describe, expect, it } from 'bun:test';
import { challenge, clientId, query, refused } from '../../test/flow';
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
});
