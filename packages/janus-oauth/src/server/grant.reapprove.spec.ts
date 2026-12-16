import { describe, expect, it } from 'bun:test';
import { deviceParams, deviceSetup, pollParams } from '../../test/device';
import {
	ada,
	bearer,
	codeOf,
	query,
	refused,
	resource,
	setup,
	tokenRequest,
} from '../../test/flow';
import { hashOAuthSecret } from '../secrets';
import { opened, refreshRequest } from './refresh.fixtures';

/** Revoking a grant is final for everything issued under it: approving the same user, client and resource again opens a new grant, and no earlier artefact stands again. */

/** A user who approved, did not redeem the code yet, then revoked and approved again. */
async function revokedThenApprovedAgain() {
	const env = setup();
	await env.ready;
	const user = await env.auth.create(ada);
	const old = await env.oauth.approve(
		user,
		(await env.oauth.authorize(query())).requestId,
	);
	await env.store.revokeGrant(old.grantId, env.clock.now());
	const fresh = await env.oauth.approve(
		user,
		(await env.oauth.authorize(query())).requestId,
	);
	return { ...env, user, old, fresh };
}

describe('a re-approved grant is a new grant', () => {
	it('opens a new grant id, and the revoked one stays refused', async () => {
		const { store, old, fresh } = await revokedThenApprovedAgain();
		expect(fresh.grantId).not.toBe(old.grantId);
		expect(await store.findGrant(fresh.grantId)).toMatchObject({
			revokedAt: null,
		});
		const earlier = await store.findGrant(old.grantId);
		expect(earlier === null || earlier.revokedAt !== null).toBe(true);
	});

	it('refuses an authorization code issued before the revocation, and accepts the new one', async () => {
		const { oauth, old, fresh } = await revokedThenApprovedAgain();
		expect(
			await refused(oauth.exchangeCode(tokenRequest(codeOf(old.redirectTo)))),
		).toMatchObject({ code: 'invalid_grant' });
		await expect(
			oauth.exchangeCode(tokenRequest(codeOf(fresh.redirectTo))),
		).resolves.toMatchObject({ token_type: 'Bearer' });
	});

	it('a refused old code does not revoke the new grant', async () => {
		const { oauth, store, old, fresh } = await revokedThenApprovedAgain();
		await refused(oauth.exchangeCode(tokenRequest(codeOf(old.redirectTo))));
		expect((await store.findGrant(fresh.grantId))?.revokedAt).toBeNull();
	});

	it('refuses a refresh token stored under the revoked grant, and accepts the new one', async () => {
		const { oauth, store, user, first, grantId, clock } = await opened();
		await store.revokeGrant(grantId, clock.now());
		// A token inserted after the revocation (a rotation that raced it), still open.
		const raced = await store.findRefreshToken(
			hashOAuthSecret(first.refresh_token),
		);
		if (raced === null) throw new Error('expected the refresh token');
		await store.insertRefreshToken({
			...raced,
			tokenHash: hashOAuthSecret('raced-refresh-token'),
			rotatedAt: null,
			revokedAt: null,
		});
		const again = await oauth.approve(
			user,
			(await oauth.authorize(query())).requestId,
		);
		expect(again.grantId).not.toBe(grantId);
		expect(
			await refused(oauth.exchange(refreshRequest('raced-refresh-token'))),
		).toMatchObject({ code: 'invalid_grant' });
		expect(
			await refused(oauth.exchange(refreshRequest(first.refresh_token))),
		).toMatchObject({ code: 'invalid_grant' });
		const second = await oauth.exchangeCode(
			tokenRequest(codeOf(again.redirectTo)),
		);
		await expect(
			oauth.exchange(
				refreshRequest(second.refresh_token ?? 'missing refresh token'),
			),
		).resolves.toMatchObject({ token_type: 'Bearer' });
	});

	it('refuses an access token stored under the revoked grant', async () => {
		const { oauth, store, user, first, grantId, clock } = await opened();
		await store.revokeGrant(grantId, clock.now());
		const raced = await store.findAccessToken(
			hashOAuthSecret(first.access_token),
		);
		if (raced === null) throw new Error('expected the access token');
		await store.insertAccessToken({
			...raced,
			tokenHash: hashOAuthSecret('raced-access-token'),
			revokedAt: null,
		});
		await oauth.approve(user, (await oauth.authorize(query())).requestId);
		expect(
			await oauth.authenticate(bearer('raced-access-token'), { resource }),
		).toBeNull();
	});

	it('refuses a device code approved before the revocation, and accepts a new one', async () => {
		const { oauth, store, user, clock } = await deviceSetup();
		const first = await oauth.authorizeDevice(deviceParams());
		const approved = await oauth.approveDevice(user, first.user_code);
		await store.revokeGrant(approved.grantId, clock.now());
		const second = await oauth.authorizeDevice(deviceParams());
		const again = await oauth.approveDevice(user, second.user_code);
		expect(again.grantId).not.toBe(approved.grantId);
		clock.advance(6_000);
		expect(
			await refused(
				oauth.exchange(pollParams(first.device_code, { resource })),
			),
		).toMatchObject({
			code: expect.stringMatching(/invalid_grant|expired_token|access_denied/),
		});
		await expect(
			oauth.exchange(pollParams(second.device_code, { resource })),
		).resolves.toMatchObject({ token_type: 'Bearer' });
	});

	it('refuses an access token and a refresh token older than their grant', async () => {
		const { oauth, store, first, grantId } = await opened();
		const held = await store.findGrant(grantId);
		const access = await store.findAccessToken(
			hashOAuthSecret(first.access_token),
		);
		const refresh = await store.findRefreshToken(
			hashOAuthSecret(first.refresh_token),
		);
		if (held === null || access === null || refresh === null)
			throw new Error('expected the grant and its tokens');
		// Artefacts under the grant's id that predate it: the id was given back.
		const earlier = new Date(held.createdAt.getTime() - 60_000);
		await store.insertAccessToken({
			...access,
			tokenHash: hashOAuthSecret('older-access'),
			createdAt: earlier,
		});
		await store.insertRefreshToken({
			...refresh,
			tokenHash: hashOAuthSecret('older-refresh'),
			createdAt: earlier,
		});
		expect(
			await oauth.authenticate(bearer(first.access_token), { resource }),
		).not.toBeNull();
		expect(
			await oauth.authenticate(bearer('older-access'), { resource }),
		).toBeNull();
		expect(
			await refused(oauth.exchange(refreshRequest('older-refresh'))),
		).toMatchObject({ code: 'invalid_grant' });
	});
});
