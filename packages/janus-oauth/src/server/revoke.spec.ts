import { describe, expect, it } from 'bun:test';
import { hashOAuthSecret } from '../secrets';
import { ada } from './consent.fixtures';
import {
	bearer,
	clientId,
	codeOf,
	query,
	refused,
	resource,
	setup,
	tokenRequest,
} from './flow.fixtures';

async function opened() {
	const env = setup();
	await env.ready;
	const user = await env.auth.create(ada);
	const { requestId } = await env.oauth.authorize(query());
	const { redirectTo, grantId } = await env.oauth.approve(user, requestId);
	const tokens = await env.oauth.exchangeCode(tokenRequest(codeOf(redirectTo)));
	return { ...env, user, grantId, tokens };
}

describe('revoke (RFC 7009)', () => {
	it('an access token revokes only itself', async () => {
		const { oauth, store, tokens, grantId } = await opened();
		await oauth.revoke({ token: tokens.access_token });
		expect(
			await oauth.authenticate(bearer(tokens.access_token), { resource }),
		).toBeNull();
		expect((await store.findGrant(grantId))?.revokedAt).toBeNull();
		await expect(
			oauth.exchange({
				grant_type: 'refresh_token',
				refresh_token: tokens.refresh_token,
				client_id: clientId,
			}),
		).resolves.toBeDefined();
	});

	it('a refresh token revokes its grant, its access tokens and every refresh token of it', async () => {
		const { oauth, store, tokens, grantId } = await opened();
		const next = await oauth.exchange({
			grant_type: 'refresh_token',
			refresh_token: tokens.refresh_token,
			client_id: clientId,
		});
		await oauth.revoke({
			token: next.refresh_token,
			token_type_hint: 'refresh_token',
		});
		expect((await store.findGrant(grantId))?.revokedAt).not.toBeNull();
		for (const access of [tokens.access_token, next.access_token]) {
			expect(await oauth.authenticate(bearer(access), { resource })).toBeNull();
		}
		expect(
			(await store.findRefreshToken(hashOAuthSecret(next.refresh_token)))
				?.revokedAt,
		).not.toBeNull();
		expect(
			await refused(
				oauth.exchange({
					grant_type: 'refresh_token',
					refresh_token: next.refresh_token,
					client_id: clientId,
				}),
			),
		).toMatchObject({ code: 'invalid_grant' });
	});

	it('is idempotent: twice, and an unknown token, succeed', async () => {
		const { oauth, store, tokens, grantId } = await opened();
		await oauth.revoke({ token: tokens.access_token });
		await oauth.revoke({ token: tokens.access_token });
		await oauth.revoke({ token: tokens.refresh_token });
		const first = (await store.findGrant(grantId))?.revokedAt;
		await oauth.revoke({ token: tokens.refresh_token });
		expect((await store.findGrant(grantId))?.revokedAt).toEqual(first ?? null);
		await expect(
			oauth.revoke({ token: 'never-issued' }),
		).resolves.toBeUndefined();
	});

	it('another client_id is a silent no-op', async () => {
		const { oauth, store, tokens, grantId } = await opened();
		await oauth.revoke({ token: tokens.refresh_token, client_id: 'client-2' });
		await oauth.revoke({ token: tokens.access_token, client_id: 'client-2' });
		expect((await store.findGrant(grantId))?.revokedAt).toBeNull();
		expect(
			await oauth.authenticate(bearer(tokens.access_token), { resource }),
		).not.toBeNull();
		await oauth.revoke({ token: tokens.refresh_token, client_id: clientId });
		expect((await store.findGrant(grantId))?.revokedAt).not.toBeNull();
	});

	it('a spent refresh token, without client_id, still revokes the grant (public clients)', async () => {
		const { oauth, store, tokens, grantId } = await opened();
		await oauth.exchange({
			grant_type: 'refresh_token',
			refresh_token: tokens.refresh_token,
			client_id: clientId,
		});
		await oauth.revoke({ token: tokens.refresh_token });
		expect((await store.findGrant(grantId))?.revokedAt).not.toBeNull();
	});

	it('a missing token is invalid_request', async () => {
		const { oauth } = await opened();
		expect(await refused(oauth.revoke({}))).toMatchObject({
			code: 'invalid_request',
		});
	});
});
