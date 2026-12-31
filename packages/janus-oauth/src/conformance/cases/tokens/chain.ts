/** The optional `revokeTokenChain`: one sign-in's tokens closed, the rest of the grant left standing. */

import { mintId } from '@softistx/janus';
import { equal } from '../../assert';
import { accessOf, at, grantOf, HOUR, refreshOf, T0 } from '../../fixtures';
import type { OAuthStoreCase, OAuthStoreContext } from '../../types';

const group = 'tokens';
const needs = 'chainRevocation';

type Store = OAuthStoreContext['store'];

const first = mintId(T0);
const second = mintId(T0 + 1);

/** One token of each kind, under `name`, of the chain (none: a record older than chains). */
async function pair(
	store: Store,
	grant: ReturnType<typeof grantOf>,
	name: string,
	chainId?: string,
) {
	const chain = chainId === undefined ? {} : { chainId };
	const access = accessOf(grant, name, chain);
	const refresh = refreshOf(grant, name, chain);
	await store.insertAccessToken(access);
	await store.insertRefreshToken(refresh);
	return { access, refresh };
}

/** Which of the two are revoked. */
async function revoked(
	store: Store,
	held: Awaited<ReturnType<typeof pair>>,
): Promise<readonly boolean[]> {
	const access = await store.findAccessToken(held.access.tokenHash);
	const refresh = await store.findRefreshToken(held.refresh.tokenHash);
	return [access?.revokedAt !== null, refresh?.revokedAt !== null];
}

export const tokenChainCases: readonly OAuthStoreCase[] = [
	{
		id: 'tokens.chainKept',
		group,
		needs,
		name: 'answers the chainId of a token as written, a delegated one and a rotation too, and none where none was written',
		async run({ store }) {
			const grant = grantOf();
			await store.upsertGrant(grant);
			const chained = await pair(store, grant, 'one', first);
			const older = await pair(store, grant, 'older');
			const delegated = accessOf(grant, 'delegated', {
				chainId: first,
				actor: { sub: 'client-2', clientId: 'client-2' },
			});
			await store.insertAccessToken(delegated);
			const next = {
				accessToken: accessOf(grant, 'two', { chainId: first }),
				refreshToken: refreshOf(grant, 'two', { chainId: first }),
			};
			await store.rotateRefreshToken(
				chained.refresh.tokenHash,
				next,
				at(5_000),
			);

			equal(
				await store.findAccessToken(chained.access.tokenHash),
				chained.access,
				'an inserted access token',
			);
			equal(
				await store.findAccessToken(delegated.tokenHash),
				delegated,
				'an exchanged access token',
			);
			equal(
				await store.findRefreshToken(chained.refresh.tokenHash),
				{ ...chained.refresh, rotatedAt: at(5_000) },
				'the spent refresh token',
			);
			equal(
				await store.findRefreshToken(next.refreshToken.tokenHash),
				next.refreshToken,
				'the rotation successor',
			);
			equal(
				await store.findAccessToken(next.accessToken.tokenHash),
				next.accessToken,
				'the rotation access token',
			);
			equal(
				await store.findAccessToken(older.access.tokenHash),
				older.access,
				'an access token without a chain',
			);
			equal(
				await store.findRefreshToken(older.refresh.tokenHash),
				older.refresh,
				'a refresh token without a chain',
			);
		},
	},
	{
		id: 'tokens.chainRevoke',
		group,
		needs,
		name: 'closes every token of one chain of one grant, spent ones included, and counts them',
		async run({ store }) {
			const grant = grantOf();
			const other = grantOf({ id: mintId(T0 + 2), clientId: 'client-2' });
			await store.upsertGrant(grant);
			await store.upsertGrant(other);
			const spent = await pair(store, grant, 'one', first);
			const successor = {
				access: accessOf(grant, 'two', { chainId: first }),
				refresh: refreshOf(grant, 'two', { chainId: first }),
			};
			await store.rotateRefreshToken(
				spent.refresh.tokenHash,
				{
					accessToken: successor.access,
					refreshToken: successor.refresh,
				},
				at(1_000),
			);
			const kept = await pair(store, grant, 'kept', second);
			const older = await pair(store, grant, 'older');
			const elsewhere = await pair(store, other, 'elsewhere', first);

			const chain = { grantId: grant.id, chainId: first };
			equal(
				await store.revokeTokenChain?.(chain, at(2_000)),
				{ accessTokens: 2, refreshTokens: 2, standing: 4 },
				'two of each closed; the other chain and the older tokens stand',
			);
			equal(await revoked(store, spent), [true, true], 'the spent pair');
			equal(await revoked(store, successor), [true, true], 'the successors');
			equal(await revoked(store, kept), [false, false], 'another chain');
			equal(await revoked(store, older), [false, false], 'no chain');
			equal(await revoked(store, elsewhere), [false, false], 'another grant');
			equal(
				(await store.findGrant(grant.id))?.revokedAt,
				null,
				'the grant is not revoked',
			);
			equal(
				await store.revokeTokenChain?.(chain, at(3_000)),
				{ accessTokens: 0, refreshTokens: 0, standing: 4 },
				'a second call closes nothing',
			);
		},
	},
	{
		id: 'tokens.chainAbsent',
		group,
		needs,
		name: 'without a chainId, closes the tokens that have none and no other',
		async run({ store }) {
			const grant = grantOf();
			await store.upsertGrant(grant);
			const older = await pair(store, grant, 'older');
			const chained = await pair(store, grant, 'one', first);

			equal(
				await store.revokeTokenChain?.({ grantId: grant.id }, at(1_000)),
				{ accessTokens: 1, refreshTokens: 1, standing: 2 },
				'one of each closed',
			);
			equal(await revoked(store, older), [true, true], 'the older pair');
			equal(await revoked(store, chained), [false, false], 'the chain');
		},
	},
	{
		id: 'tokens.chainStanding',
		group,
		needs,
		name: 'counts as standing neither a revoked, a spent nor a lapsed token',
		async run({ store }) {
			const grant = grantOf();
			await store.upsertGrant(grant);
			await pair(store, grant, 'one', first);
			await store.insertAccessToken(
				accessOf(grant, 'lapsed', { chainId: second, expiresAt: at(500) }),
			);
			await store.insertRefreshToken(
				refreshOf(grant, 'spent', { chainId: second, rotatedAt: at(500) }),
			);
			await store.insertRefreshToken(
				refreshOf(grant, 'old', { chainId: second, expiresAt: at(500) }),
			);
			await store.insertAccessToken(
				accessOf(grant, 'ended', { chainId: second, revokedAt: at(500) }),
			);

			equal(
				await store.revokeTokenChain?.(
					{ grantId: grant.id, chainId: first },
					at(HOUR / 2),
				),
				{ accessTokens: 1, refreshTokens: 1, standing: 0 },
				'nothing left that gives access',
			);
		},
	},
];
