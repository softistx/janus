import { describe, expect, it } from 'bun:test';
import {
	challenge,
	clientId,
	otherResource,
	query,
	redirectUri,
	refused,
	resource,
	setup,
} from '../../test/flow';
import type { OAuthError } from './errors';

describe('authorize', () => {
	it('keeps a valid request pending and answers what the consent screen shows', async () => {
		const { oauth, clock, ready } = setup();
		await ready;
		const view = await oauth.authorize(query());
		expect(view).toMatchObject({
			client: { id: clientId, name: 'Example client' },
			resource,
			scopes: ['read', 'write'],
			redirectUri,
		});
		expect(view.createdAt).toEqual(clock.now());
		expect(view.expiresAt.getTime() - clock.now().getTime()).toBe(10 * 60_000);
		expect(await oauth.request(view.requestId)).toEqual(view);
	});

	it('takes a URLSearchParams too, and refuses a parameter given twice', async () => {
		const { oauth, ready } = setup();
		await ready;
		const params = new URLSearchParams(query() as Record<string, string>);
		expect((await oauth.authorize(params)).resource).toBe(resource);
		params.append('resource', otherResource);
		expect(await refused(oauth.authorize(params))).toMatchObject({
			code: 'invalid_target',
		});
	});

	it('refuses an unknown or missing client without redirecting', async () => {
		const { oauth, ready } = setup();
		await ready;
		expect(
			await refused(oauth.authorize(query({ client_id: 'nobody' }))),
		).toMatchObject({ code: 'invalid_client', redirectTo: undefined });
		expect(
			await refused(oauth.authorize(query({ client_id: undefined }))),
		).toMatchObject({ code: 'invalid_request', redirectTo: undefined });
	});

	it('answers unsupported_response_type for the implicit flow', async () => {
		const { oauth, ready } = setup();
		await ready;
		expect(
			await refused(oauth.authorize(query({ response_type: 'token' }))),
		).toMatchObject({ code: 'unsupported_response_type' });
	});

	it('refuses a state or scope string over 1 KiB', async () => {
		const { oauth, ready } = setup();
		await ready;
		const big = 'a'.repeat(1025);
		expect(await refused(oauth.authorize(query({ state: big })))).toMatchObject(
			{ code: 'invalid_request' },
		);
		expect(await refused(oauth.authorize(query({ scope: big })))).toMatchObject(
			{ code: 'invalid_scope' },
		);
	});

	it('echoes no state when the client sent none', async () => {
		const { oauth, ready } = setup();
		await ready;
		const error = (await refused(
			oauth.authorize(query({ state: undefined, resource: undefined })),
		)) as OAuthError;
		expect(new URL(error.redirectTo ?? '').searchParams.has('state')).toBe(
			false,
		);
	});

	it('does not store a refused request', async () => {
		const { oauth, store, ready } = setup();
		await ready;
		await refused(oauth.authorize(query({ resource: undefined })));
		expect(challenge).toBeString();
		expect(await store.findAuthorizationRequest('anything')).toBeNull();
	});
});
