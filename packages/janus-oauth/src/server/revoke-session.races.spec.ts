/** A session ended while a request is between its read and its write. */

import { describe, expect, it } from 'bun:test';
import { StoreFailure } from '@softistx/janus';
import { refreshOf, refused, resource } from '../../test/flow';
import {
	active,
	before,
	buried,
	consent,
	deviceUndoSetup,
	ENDED,
	exchange,
	inserted,
	OTHER,
	refresh,
	signedIn,
	startDevice,
	twoSessions,
	undoSetup,
} from './revoke-session.fixtures';

const ended = { code: 'invalid_grant', message: 'the session was ended' };
const notApproved = {
	code: 'invalid_request',
	message: 'the session was ended',
};

const alreadyEnded = { grantId: expect.any(String), sessionEnded: true };

/** What each `oauth.refresh.reused` event told. */
const reuses = (env: Awaited<ReturnType<typeof undoSetup>>) =>
	env.seen.filter((e) => e.type === 'oauth.refresh.reused').map((e) => e.data);

/** `revokedAt` of the user's grant to the client the two sessions share. */
const stands = async (env: Awaited<ReturnType<typeof undoSetup>>) =>
	(await env.store.findUserGrant(env.user.id, 'client-1', resource))?.revokedAt;

describe('a session ended during a token request', () => {
	it('refuses a code exchange and leaves no live token of it', async () => {
		const { env, other } = await twoSessions();
		const { code } = await consent(env, 'read', { sid: ENDED });
		const tokens = inserted(env);
		before(env, 'insertAccessToken', () => env.oauth.revokeSession(ENDED));
		expect(await refused(exchange(env, code))).toMatchObject(ended);
		expect(await tokens()).toEqual({ written: 1, live: 0 });
		expect(await stands(env)).toBeNull();
		await refresh(env, refreshOf(other));
	});

	it('refuses a refresh rotation and leaves no live token of it', async () => {
		const { env, other, ended: mine } = await twoSessions();
		const tokens = inserted(env);
		before(env, 'rotateRefreshToken', () => buried(env, ENDED));
		expect(await refused(refresh(env, refreshOf(mine)))).toMatchObject(ended);
		expect((await tokens()).live).toBe(0);
		expect(await active(env, mine.access_token)).toBe(false);
		expect(await stands(env)).toBeNull();
		await refresh(env, refreshOf(other));
	});

	it('refuses a rotation whose token the revocation reached first', async () => {
		const { env, other, ended: mine } = await twoSessions();
		before(env, 'rotateRefreshToken', () => env.oauth.revokeSession(ENDED));
		expect(await refused(refresh(env, refreshOf(mine)))).toMatchObject({
			code: 'invalid_grant',
		});
		expect(await stands(env)).toBeNull();
		await refresh(env, refreshOf(other));
	});

	it('keeps the grant when a spent token of it is shown before the sweep', async () => {
		const { env, other, ended: mine } = await twoSessions();
		const next = await refresh(env, refreshOf(mine));
		buried(env, ENDED);
		expect(await refused(refresh(env, refreshOf(mine)))).toMatchObject(ended);
		expect(await active(env, next.access_token)).toBe(false);
		expect(await stands(env)).toBeNull();
		expect(reuses(env)).toEqual([alreadyEnded]);
		await refresh(env, refreshOf(other));
	});

	it('keeps the grant when a concurrent rotation spent the token', async () => {
		const { env, other, ended: mine } = await twoSessions();
		before(env, 'rotateRefreshToken', async () => {
			await refresh(env, refreshOf(mine));
			buried(env, ENDED);
		});
		expect(await refused(refresh(env, refreshOf(mine)))).toMatchObject(ended);
		expect(await stands(env)).toBeNull();
		expect(reuses(env)).toEqual([alreadyEnded]);
		await refresh(env, refreshOf(other));
	});

	it('keeps the grant when a token of it is shown after the revocation', async () => {
		const { env, other, ended: mine } = await twoSessions();
		const next = await refresh(env, refreshOf(mine));
		await env.oauth.revokeSession(ENDED);
		for (const token of [refreshOf(mine), refreshOf(next)]) {
			expect(await refused(refresh(env, token))).toMatchObject({
				code: 'invalid_grant',
			});
		}
		// The spent one is a reuse, told even though the sweep revoked it; the other is not.
		expect(reuses(env)).toEqual([alreadyEnded]);
		expect(await stands(env)).toBeNull();
		await refresh(env, refreshOf(other));
	});

	it('refuses a device exchange and leaves no live token of it', async () => {
		const env = await deviceUndoSetup();
		const device = await startDevice(env);
		await env.oauth.approveDevice(env.user, device.userCode, { sid: ENDED });
		const tokens = inserted(env);
		before(env, 'insertAccessToken', () => env.oauth.revokeSession(ENDED));
		expect(await refused(device.poll())).toMatchObject(ended);
		expect(await tokens()).toEqual({ written: 1, live: 0 });
	});

	it('hands out nothing when the tombstone cannot be read', async () => {
		const { env } = await twoSessions();
		const { code } = await consent(env, 'read', { sid: ENDED });
		env.store.isSessionRevoked = async () => {
			throw new StoreFailure('the store is unreachable', {
				cause: new Error('down'),
			});
		};
		expect(await refused(exchange(env, code))).toBeInstanceOf(StoreFailure);
	});
});

describe('a session ended during a consent', () => {
	it('refuses the approval and restores the grant it wrote over', async () => {
		const env = await undoSetup();
		const other = await signedIn(env, OTHER);
		env.clock.advance(1_000);
		const hashes: string[] = [];
		const insert = env.store.insertOAuthCode;
		env.store.insertOAuthCode = async (record) => {
			await env.oauth.revokeSession(ENDED);
			hashes.push(record.codeHash);
			return insert.call(env.store, record);
		};
		const approval = consent(env, 'read write', { sid: ENDED });
		expect(await refused(approval)).toMatchObject(notApproved);
		env.store.insertOAuthCode = insert;
		const [hash = ''] = hashes;
		expect(
			await env.store.consumeOAuthCode(hash, env.clock.now()),
		).toMatchObject({ status: 'absent' });
		const grant = await env.store.findUserGrant(
			env.user.id,
			'client-1',
			resource,
		);
		expect(grant).toMatchObject({ revokedAt: null, scopes: ['read'] });
		await refresh(env, refreshOf(other));
	});

	it('revokes the grant the refused approval had created', async () => {
		const env = await undoSetup();
		before(env, 'insertOAuthCode', () => env.oauth.revokeSession(ENDED));
		const approval = consent(env, 'read', { sid: ENDED });
		expect(await refused(approval)).toMatchObject(notApproved);
		expect(await stands(env)).toBeInstanceOf(Date);
	});

	it('refuses the approval and leaves the grant of a store without undo', async () => {
		const env = await undoSetup();
		Object.assign(env.store, {
			withdrawApproval: undefined,
			restoreGrant: undefined,
		});
		before(env, 'insertOAuthCode', () => env.oauth.revokeSession(ENDED));
		const approval = consent(env, 'read', { sid: ENDED });
		expect(await refused(approval)).toMatchObject(notApproved);
		expect(await stands(env)).toBeNull();
	});

	it('refuses a device approval, denies the device and writes no grant', async () => {
		const env = await deviceUndoSetup();
		const device = await startDevice(env);
		before(env, 'decideDeviceAuthorization', () =>
			env.oauth.revokeSession(ENDED),
		);
		const approval = env.oauth.approveDevice(env.user, device.userCode, {
			sid: ENDED,
		});
		expect(await refused(approval)).toMatchObject(notApproved);
		expect(await refused(device.poll())).toMatchObject({
			code: 'access_denied',
		});
		expect(
			await env.store.findUserGrant(env.user.id, 'device-1', resource),
		).toBeNull();
	});
});
