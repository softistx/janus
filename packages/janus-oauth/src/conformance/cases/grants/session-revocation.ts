import { mintId } from '@softistx/janus';
import { equal } from '../../assert';
import {
	accessOf,
	approvalOf,
	at,
	codeOf,
	deviceOf,
	deviceStoreOf,
	grantOf,
	HOUR,
	hashOf,
	refreshOf,
	T0,
} from '../../fixtures';
import type { OAuthStoreCase } from '../../types';
import { sessionRevocationStoreOf } from './session-revocation-store';

const SID = 'ses_0S6_WzA2Mj';
const OTHER = 'ses_other';

const call = (now = 10, until = HOUR) => ({ at: at(now), until: at(until) });

const NONE = {
	accessTokens: 0,
	refreshTokens: 0,
	codes: 0,
	deviceAuthorizations: 0,
};

/** One grant two sessions of a client share: what a revocation of one must leave to the other. */
const shared = () => grantOf({ id: mintId(T0) });

/**
 * The optional `sessionRevocation` capability (`revokeSession`,
 * `isSessionRevoked`): a store that implements neither passes these cases
 * untried.
 */
export const grantSessionRevocationCases: readonly OAuthStoreCase[] = [
	{
		id: 'grants.revokeSessionTokens',
		group: 'grants',
		name: 'revokeSession revokes every token of the sid, rotated ones too, and leaves the grant and the other sessions',
		async run({ store: opened }) {
			const store = sessionRevocationStoreOf(opened);
			if (store === null) return;
			const grant = shared();
			await store.upsertGrant(grant);
			const spent = refreshOf(grant, 'spent', { sid: SID, rotatedAt: at(1) });
			const successor = refreshOf(grant, 'successor', { sid: SID });
			const access = accessOf(grant, 'a', { sid: SID });
			const earlier = accessOf(grant, 'earlier', {
				sid: SID,
				revokedAt: at(2),
			});
			const theirs = [
				accessOf(grant, 'b', { sid: OTHER }),
				accessOf(grant, 'none'),
			] as const;
			const theirRefresh = refreshOf(grant, 'b', { sid: OTHER });
			await store.insertRefreshToken(spent);
			await store.insertRefreshToken(successor);
			await store.insertRefreshToken(theirRefresh);
			for (const token of [access, earlier, ...theirs]) {
				await store.insertAccessToken(token);
			}

			equal(
				await store.revokeSession(SID, call()),
				{ ...NONE, accessTokens: 1, refreshTokens: 2 },
				'what this call ended',
			);
			equal(
				await store.findAccessToken(access.tokenHash),
				{ ...access, revokedAt: at(10) },
				'the access token of the session',
			);
			equal(
				await store.findAccessToken(earlier.tokenHash),
				earlier,
				'one already revoked keeps its date',
			);
			for (const token of [spent, successor]) {
				equal(
					await store.findRefreshToken(token.tokenHash),
					{ ...token, revokedAt: at(10) },
					'every refresh token of the session',
				);
			}
			for (const token of theirs) {
				equal(
					await store.findAccessToken(token.tokenHash),
					token,
					'the access tokens of no session or another',
				);
			}
			equal(
				await store.findRefreshToken(theirRefresh.tokenHash),
				theirRefresh,
				"the other session's refresh token",
			);
			equal(await store.findGrant(grant.id), grant, 'the grant');

			const next = {
				accessToken: accessOf(grant, 'next', { sid: SID }),
				refreshToken: refreshOf(grant, 'next', { sid: SID }),
			};
			for (const token of [successor, spent]) {
				equal(
					await store.rotateRefreshToken(token.tokenHash, next, at(20)),
					{ status: 'absent' },
					'a revoked token rotates no more, spent or not',
				);
			}
			equal(
				(
					await store.rotateRefreshToken(
						theirRefresh.tokenHash,
						{
							accessToken: accessOf(grant, 'b2', { sid: OTHER }),
							refreshToken: refreshOf(grant, 'b2', { sid: OTHER }),
						},
						at(20),
					)
				).status,
				'rotated',
				"the other session's refresh token still rotates",
			);
		},
	},
	{
		id: 'grants.revokeSessionCodes',
		group: 'grants',
		name: 'revokeSession deletes the unconsumed codes of the sid, and keeps a consumed one for replay detection',
		async run({ store: opened }) {
			const store = sessionRevocationStoreOf(opened);
			if (store === null) return;
			const open = codeOf({ codeHash: hashOf('open'), sid: SID });
			const spent = codeOf({ codeHash: hashOf('spent'), sid: SID });
			const theirs = codeOf({ codeHash: hashOf('theirs'), sid: OTHER });
			const plain = codeOf({ codeHash: hashOf('plain') });
			for (const code of [open, spent, theirs, plain]) {
				await store.insertOAuthCode(code);
			}
			await store.consumeOAuthCode(spent.codeHash, at(0));

			equal(
				await store.revokeSession(SID, call()),
				{ ...NONE, codes: 1 },
				'one code was still to be spent',
			);
			equal(
				await store.consumeOAuthCode(open.codeHash, at(20)),
				{ status: 'absent' },
				'deleted, never marked consumed: that would read as a replay',
			);
			equal(
				(await store.consumeOAuthCode(spent.codeHash, at(20))).status,
				'replayed',
				'a spent code is still told from an unknown one',
			);
			for (const code of [theirs, plain]) {
				equal(
					(await store.consumeOAuthCode(code.codeHash, at(20))).status,
					'consumed',
					'the codes of no session or another',
				);
			}
		},
	},
	{
		id: 'grants.revokeSessionDevices',
		group: 'grants',
		needs: 'device',
		name: 'revokeSession denies the approved, unconsumed device authorizations of the sid',
		async run({ store: opened }) {
			const store = sessionRevocationStoreOf(opened);
			if (store === null) return;
			const devices = deviceStoreOf(store);
			const expected = { clientId: 'client-1', resource: null };
			const authorization = (name: string) =>
				deviceOf({
					deviceCodeHash: hashOf(`device-${name}`),
					userCodeHash: hashOf(`user-${name}`),
				});
			const approve = async (name: string, sid: string) => {
				const one = authorization(name);
				await devices.insertDeviceAuthorization(one);
				await devices.decideDeviceAuthorization(
					one.userCodeHash,
					approvalOf({ sid }),
					at(0),
				);
				return one;
			};
			const open = await approve('open', SID);
			const spent = await approve('spent', SID);
			const theirs = await approve('theirs', OTHER);
			const pending = authorization('pending');
			await devices.insertDeviceAuthorization(pending);
			await devices.pollDeviceAuthorization(
				spent.deviceCodeHash,
				at(0),
				expected,
			);

			equal(
				await store.revokeSession(SID, call()),
				{ ...NONE, deviceAuthorizations: 1 },
				'one approval was still to be spent',
			);
			const poll = async (one: { deviceCodeHash: string }) =>
				(
					await devices.pollDeviceAuthorization(
						one.deviceCodeHash,
						at(60_000),
						expected,
					)
				).status;
			equal(await poll(open), 'denied', 'the approval of the session');
			equal(await poll(spent), 'replayed', 'a consumed one is left as it is');
			equal(await poll(theirs), 'approved', 'the approval of another session');
			equal(await poll(pending), 'pending', 'a pending one has no session');
		},
	},
	{
		id: 'grants.revokeSessionTombstone',
		group: 'grants',
		name: 'revokeSession leaves a tombstone until its `until`, keeps the later one, and sweeps what was stored since',
		async run({ store: opened }) {
			const store = sessionRevocationStoreOf(opened);
			if (store === null) return;
			const grant = shared();
			await store.upsertGrant(grant);
			equal(
				await store.isSessionRevoked(SID, at(0)),
				false,
				'a session nobody ended',
			);

			equal(
				await store.revokeSession(SID, call(10, HOUR)),
				NONE,
				'nothing yet',
			);
			equal(
				await store.isSessionRevoked(SID, at(HOUR - 1)),
				true,
				'until its `until`',
			);
			equal(await store.isSessionRevoked(SID, at(HOUR)), false, 'then lapsed');
			equal(
				await store.isSessionRevoked(OTHER, at(0)),
				false,
				'another session',
			);

			await store.revokeSession(SID, call(10, HOUR / 2));
			equal(
				await store.isSessionRevoked(SID, at(HOUR - 1)),
				true,
				'an earlier `until` does not shorten it',
			);
			await store.revokeSession(SID, call(10, 2 * HOUR));
			equal(
				await store.isSessionRevoked(SID, at(2 * HOUR - 1)),
				true,
				'a later one extends it',
			);

			const late = refreshOf(grant, 'late', { sid: SID });
			await store.insertRefreshToken(late);
			equal(
				await store.revokeSession(SID, call(20, HOUR)),
				{ ...NONE, refreshTokens: 1 },
				'a second call sweeps what was stored since',
			);
			equal(
				await store.revokeSession(SID, call(30, HOUR)),
				NONE,
				'and then nothing',
			);
			equal(
				(await store.findRefreshToken(late.tokenHash))?.revokedAt,
				at(20),
				'revoked at the date of the call that found it',
			);
		},
	},
];
