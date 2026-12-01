import { equal, ok } from '../../assert';
import {
	accessOf,
	at,
	grantOf,
	HOUR,
	hashOf,
	JKT,
	refreshOf,
} from '../../fixtures';
import type { OAuthStoreCase } from '../../types';

const group = 'tokens';

export const tokenStoredCases: readonly OAuthStoreCase[] = [
	{
		id: 'tokens.accessRoundTrip',
		group,
		name: 'answers an access token as written, scopes in order and dates to the millisecond',
		async run({ store }) {
			const token = accessOf(grantOf({ scopes: ['write', 'read'] }), 'a');
			await store.insertAccessToken(token);
			const found = await store.findAccessToken(token.tokenHash);
			equal(found, token, 'findAccessToken answers the token as written');
			ok(
				found?.expiresAt instanceof Date,
				'findAccessToken: expiresAt is a Date',
			);
			equal(
				await store.findAccessToken(hashOf('nobody')),
				null,
				'findAccessToken of a stranger',
			);
		},
	},
	{
		id: 'tokens.accessLapsedVerbatim',
		group,
		name: 'answers a lapsed or revoked access token as it is — expiry is the server decision',
		async run({ store }) {
			const lapsed = accessOf(grantOf(), 'lapsed', { expiresAt: at(-1) });
			await store.insertAccessToken(lapsed);
			equal(
				await store.findAccessToken(lapsed.tokenHash),
				lapsed,
				'findAccessToken of a lapsed token',
			);
			const token = accessOf(grantOf(), 'a');
			await store.insertAccessToken(token);
			equal(
				await store.revokeAccessToken(token.tokenHash, at(10)),
				true,
				'revokeAccessToken',
			);
			equal(
				await store.revokeAccessToken(token.tokenHash, at(99)),
				true,
				'revokeAccessToken again',
			);
			equal(
				await store.findAccessToken(token.tokenHash),
				{ ...token, revokedAt: at(10) },
				'findAccessToken keeps the first revokedAt',
			);
			equal(
				await store.revokeAccessToken(hashOf('nobody'), at(10)),
				false,
				'revokeAccessToken of a stranger',
			);
		},
	},
	{
		id: 'tokens.insertIdempotent',
		group,
		name: 'writes nothing when a token with this hash exists',
		async run({ store }) {
			const grant = grantOf();
			const access = accessOf(grant, 'a');
			const refresh = refreshOf(grant, 'a');
			await store.insertAccessToken(access);
			await store.insertRefreshToken(refresh);
			await store.insertAccessToken({ ...access, expiresAt: at(2 * HOUR) });
			await store.insertRefreshToken({ ...refresh, expiresAt: at(2 * HOUR) });
			equal(
				await store.findAccessToken(access.tokenHash),
				access,
				'the first access token stands',
			);
			equal(
				await store.findRefreshToken(refresh.tokenHash),
				refresh,
				'the first refresh token stands',
			);
		},
	},
	{
		id: 'tokens.refreshRoundTrip',
		group,
		name: 'answers a refresh token as written, both expiries included, and revokes it',
		async run({ store }) {
			const token = refreshOf(grantOf(), 'a');
			await store.insertRefreshToken(token);
			equal(
				await store.findRefreshToken(token.tokenHash),
				token,
				'findRefreshToken',
			);
			equal(
				await store.revokeRefreshToken(token.tokenHash, at(10)),
				true,
				'revokeRefreshToken',
			);
			equal(
				await store.findRefreshToken(token.tokenHash),
				{ ...token, revokedAt: at(10) },
				'findRefreshToken after revoke',
			);
			equal(
				await store.revokeRefreshToken(hashOf('nobody'), at(10)),
				false,
				'revokeRefreshToken of a stranger',
			);
		},
	},
	{
		id: 'tokens.openIdRoundTrip',
		group,
		name: 'answers nonce, authTime, amr, acr and sid of an access and a refresh token as written',
		async run({ store }) {
			const grant = grantOf();
			const openId = {
				nonce: 'n-0S6_WzA2Mj',
				authTime: at(-5_000),
				amr: ['pwd', 'otp'],
				acr: 'urn:example:mfa',
				sid: 'ses_0S6_WzA2Mj',
			};
			const access = accessOf(grant, 'oidc', openId);
			const refresh = refreshOf(grant, 'oidc', openId);
			await store.insertAccessToken(access);
			await store.insertRefreshToken(refresh);
			equal(
				await store.findAccessToken(access.tokenHash),
				access,
				'findAccessToken answers the OpenID fields',
			);
			equal(
				await store.findRefreshToken(refresh.tokenHash),
				refresh,
				'findRefreshToken answers the OpenID fields',
			);
		},
	},
	{
		id: 'tokens.jktRoundTrip',
		group,
		name: 'answers the DPoP thumbprint of an access and a refresh token as written, and none when they had none',
		async run({ store }) {
			const grant = grantOf();
			const bound = accessOf(grant, 'bound', { jkt: JKT });
			const boundRefresh = refreshOf(grant, 'bound', { jkt: JKT });
			const plain = accessOf(grant, 'plain');
			const plainRefresh = refreshOf(grant, 'plain');
			for (const record of [bound, plain]) {
				await store.insertAccessToken(record);
			}
			for (const record of [boundRefresh, plainRefresh]) {
				await store.insertRefreshToken(record);
			}
			equal(
				await store.findAccessToken(bound.tokenHash),
				bound,
				'findAccessToken answers jkt',
			);
			equal(
				await store.findRefreshToken(boundRefresh.tokenHash),
				boundRefresh,
				'findRefreshToken answers jkt',
			);
			equal(
				(await store.findAccessToken(plain.tokenHash))?.jkt,
				undefined,
				'an access token without it has none',
			);
			equal(
				(await store.findRefreshToken(plainRefresh.tokenHash))?.jkt,
				undefined,
				'a refresh token without it has none',
			);
		},
	},
	{
		id: 'tokens.actor',
		group,
		name: 'answers the actor of a delegated access token as written, and none when it had none',
		async run({ store }) {
			const grant = grantOf();
			const delegated = accessOf(grant, 'delegated', {
				actor: { sub: 'client-2', clientId: 'client-2' },
			});
			const subOnly = accessOf(grant, 'sub-only', { actor: { sub: 'user-9' } });
			const plain = accessOf(grant, 'plain');
			for (const record of [delegated, subOnly, plain]) {
				await store.insertAccessToken(record);
			}
			equal(
				await store.findAccessToken(delegated.tokenHash),
				delegated,
				'findAccessToken answers the actor',
			);
			equal(
				(await store.findAccessToken(subOnly.tokenHash))?.actor,
				{ sub: 'user-9' },
				'an actor without a client stays without one',
			);
			const found = await store.findAccessToken(plain.tokenHash);
			equal(found?.actor, undefined, 'a token without an actor has none');
			const mutable = await store.findAccessToken(delegated.tokenHash);
			if (mutable?.actor !== undefined) {
				(mutable.actor as { sub: string }).sub = 'tampered';
			}
			equal(
				(await store.findAccessToken(delegated.tokenHash))?.actor,
				delegated.actor,
				'a caller mutating a read actor does not reach the store',
			);
			ok(
				found !== null && !('actor' in found),
				'no actor key on a plain token',
			);
		},
	},
];
