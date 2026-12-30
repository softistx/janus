/** The optional `claimRefreshReuse`: the atomic count of the tolerated uses of a spent token. */

import { equal } from '../../assert';
import { accessOf, at, grantOf, refreshOf } from '../../fixtures';
import type { OAuthStoreCase, OAuthStoreContext } from '../../types';

const group = 'tokens';
const needs = 'refreshReuse';

/** A spent refresh token of a standing grant, under `name`. */
async function spentToken(store: OAuthStoreContext['store'], name: string) {
	const grant = grantOf();
	const current = refreshOf(grant, name);
	await store.upsertGrant(grant);
	await store.insertRefreshToken(current);
	const rotation = await store.rotateRefreshToken(
		current.tokenHash,
		{
			accessToken: accessOf(grant, `${name}-next`),
			refreshToken: refreshOf(grant, `${name}-next`),
		},
		at(5_000),
	);
	equal(rotation.status, 'rotated', 'the token rotates');
	return { grant, current };
}

/** `count` claims one after the other. */
async function claims(
	store: OAuthStoreContext['store'],
	tokenHash: string,
	limit: number,
	count: number,
) {
	const answers: (boolean | undefined)[] = [];
	for (let claim = 0; claim < count; claim++) {
		answers.push(await store.claimRefreshReuse?.(tokenHash, limit));
	}
	return answers;
}

export const tokenReuseCases: readonly OAuthStoreCase[] = [
	{
		id: 'tokens.claimReuse',
		group,
		needs,
		name: 'claims a reuse of a spent refresh token up to the limit, per token, and leaves the record as read',
		async run({ store }) {
			const { current } = await spentToken(store, 'one');
			const other = await spentToken(store, 'two');

			equal(
				await claims(store, current.tokenHash, 3, 5),
				[true, true, true, false, false],
				'three claims of a limit of three, then none',
			);
			equal(
				await claims(store, other.current.tokenHash, 3, 1),
				[true],
				'each token has its own count',
			);
			equal(
				await store.findRefreshToken(current.tokenHash),
				{ ...current, rotatedAt: at(5_000) },
				'the count is not part of the record',
			);
		},
	},
	{
		id: 'tokens.claimReuseRefused',
		group,
		needs,
		name: 'claims nothing of a refresh token that is absent, not rotated, or revoked',
		async run({ store }) {
			const grant = grantOf();
			const standing = refreshOf(grant, 'standing');
			await store.insertRefreshToken(standing);
			equal(
				await claims(store, standing.tokenHash, 20, 1),
				[false],
				'a token not rotated',
			);
			equal(
				await claims(store, refreshOf(grant, 'absent').tokenHash, 20, 1),
				[false],
				'an absent token',
			);

			const revoked = await spentToken(store, 'one');
			await store.revokeRefreshToken(revoked.current.tokenHash, at(6_000));
			equal(
				await claims(store, revoked.current.tokenHash, 20, 1),
				[false],
				'a revoked token',
			);

			const ended = await spentToken(store, 'two');
			await store.revokeGrant(ended.grant.id, at(6_000));
			equal(
				await claims(store, ended.current.tokenHash, 20, 1),
				[false],
				'a token of a revoked grant',
			);
		},
	},
	{
		id: 'tokens.claimReuseConcurrent',
		group,
		needs,
		name: 'gives exactly the limit of claims to concurrent calls',
		async run({ store }) {
			const { current } = await spentToken(store, 'one');

			const answers = await Promise.all(
				Array.from({ length: 40 }, () =>
					store.claimRefreshReuse?.(current.tokenHash, 20),
				),
			);

			equal(
				answers.filter((claimed) => claimed === true).length,
				20,
				'40 concurrent claims of a limit of 20',
			);
		},
	},
];
