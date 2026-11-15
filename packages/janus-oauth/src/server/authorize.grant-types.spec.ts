import { describe, expect, it } from 'bun:test';
import { clientId, query, redirectUri, refused, setup } from '../../test/flow';
import { DEVICE_GRANT } from '../store/types';
import { OAuthError } from './errors';

async function withGrants(grantTypes?: readonly string[]) {
	const env = setup();
	await env.ready;
	const client = await env.store.findClient(clientId);
	if (client === null) throw new Error('the fixture client is missing');
	await env.store.upsertClient({
		...client,
		...(grantTypes === undefined ? {} : { grantTypes: grantTypes as never }),
	});
	return env;
}

describe('authorize: the client grantTypes', () => {
	it('refuses a client that does not list authorization_code, redirected with the request state', async () => {
		for (const grants of [[DEVICE_GRANT], ['refresh_token'], []]) {
			const { oauth } = await withGrants(grants);
			const error = await refused(oauth.authorize(query()));
			expect(error).toBeInstanceOf(OAuthError);
			expect(error).toMatchObject({
				code: 'unauthorized_client',
				message:
					'this client is not registered for the authorization code grant',
			});
			const to = new URL((error as OAuthError).redirectTo ?? '');
			expect(`${to.origin}${to.pathname}`).toBe(redirectUri);
			expect(to.searchParams.get('error')).toBe('unauthorized_client');
			expect(to.searchParams.get('state')).toBe('xyz');
		}
	});

	it('is checked after the redirect URI: an unregistered one is still shown, never redirected', async () => {
		const { oauth } = await withGrants([DEVICE_GRANT]);
		const error = await refused(
			oauth.authorize(query({ redirect_uri: 'https://evil.example.test/cb' })),
		);
		expect(error).toMatchObject({
			code: 'invalid_request',
			redirectTo: undefined,
		});
	});

	it('lets through a client that lists it, with or without refresh_token, and one with no list', async () => {
		for (const grants of [
			['authorization_code'],
			['authorization_code', 'refresh_token'],
			undefined,
		]) {
			const { oauth } = await withGrants(grants);
			expect((await oauth.authorize(query())).requestId).toBeString();
		}
	});
});
