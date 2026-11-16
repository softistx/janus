import { equal } from '../../assert';
import { accessOf, at, grantOf, hashOf, JKT, refreshOf } from '../../fixtures';
import type { OAuthStoreCase } from '../../types';

const group = 'tokens';

export const tokenRotateCases: readonly OAuthStoreCase[] = [
	{
		id: 'tokens.rotate',
		group,
		name: 'rotates a refresh token: marks it, stores the new pair, answers the old token as it was',
		async run({ store }) {
			const grant = grantOf();
			const current = refreshOf(grant, 'one');
			const next = {
				accessToken: accessOf(grant, 'two'),
				refreshToken: refreshOf(grant, 'two', { createdAt: at(5_000) }),
			};
			await store.insertRefreshToken(current);

			equal(
				await store.rotateRefreshToken(current.tokenHash, next, at(5_000)),
				{ status: 'rotated', previous: current },
				'rotateRefreshToken answers the token as it was',
			);
			equal(
				await store.findRefreshToken(current.tokenHash),
				{ ...current, rotatedAt: at(5_000) },
				'the old token is marked rotated',
			);
			equal(
				await store.findRefreshToken(next.refreshToken.tokenHash),
				next.refreshToken,
				'the new refresh token is stored',
			);
			equal(
				await store.findAccessToken(next.accessToken.tokenHash),
				next.accessToken,
				'the new access token is stored',
			);
		},
	},
	{
		id: 'tokens.rotateOpenId',
		group,
		name: 'rotates a token that carries OpenID fields, and stores them on the new pair as written',
		async run({ store }) {
			const grant = grantOf();
			const openId = {
				nonce: 'n-0S6_WzA2Mj',
				authTime: at(-5_000),
				amr: ['pwd', 'otp'],
				acr: 'urn:example:mfa',
			};
			const current = refreshOf(grant, 'one', openId);
			const next = {
				accessToken: accessOf(grant, 'two', openId),
				refreshToken: refreshOf(grant, 'two', {
					...openId,
					createdAt: at(5_000),
				}),
			};
			await store.insertRefreshToken(current);
			equal(
				await store.rotateRefreshToken(current.tokenHash, next, at(5_000)),
				{ status: 'rotated', previous: current },
				'rotateRefreshToken answers the previous token with its OpenID fields',
			);
			equal(
				await store.findRefreshToken(next.refreshToken.tokenHash),
				next.refreshToken,
				'the new refresh token keeps them',
			);
			equal(
				await store.findAccessToken(next.accessToken.tokenHash),
				next.accessToken,
				'the new access token keeps them',
			);
		},
	},
	{
		id: 'tokens.reuse',
		group,
		name: 'answers reused, and writes nothing, for a refresh token already rotated',
		async run({ store }) {
			const grant = grantOf();
			const current = refreshOf(grant, 'one');
			await store.insertRefreshToken(current);
			await store.rotateRefreshToken(
				current.tokenHash,
				{
					accessToken: accessOf(grant, 'two'),
					refreshToken: refreshOf(grant, 'two'),
				},
				at(1_000),
			);
			const second = {
				accessToken: accessOf(grant, 'three'),
				refreshToken: refreshOf(grant, 'three'),
			};
			const answer = await store.rotateRefreshToken(
				current.tokenHash,
				second,
				at(2_000),
			);
			equal(answer.status, 'reused', 'second rotateRefreshToken');
			equal(
				answer.status === 'reused' ? answer.previous.grantId : null,
				grant.id,
				'reused carries the grant to revoke',
			);
			equal(
				await store.findRefreshToken(second.refreshToken.tokenHash),
				null,
				'no refresh token was written',
			);
			equal(
				await store.findAccessToken(second.accessToken.tokenHash),
				null,
				'no access token was written',
			);
			equal(
				(await store.findRefreshToken(current.tokenHash))?.rotatedAt,
				at(1_000),
				'rotatedAt keeps the first rotation',
			);
		},
	},
	{
		id: 'tokens.rotateConcurrent',
		group,
		name: 'rotates a refresh token for exactly one of concurrent callers and stores only its pair',
		async run({ store }) {
			const grant = grantOf();
			const current = refreshOf(grant, 'one');
			await store.insertRefreshToken(current);
			const pairs = Array.from({ length: 8 }, (_, i) => ({
				accessToken: accessOf(grant, `a${i}`),
				refreshToken: refreshOf(grant, `r${i}`),
			}));
			const answers = await Promise.all(
				pairs.map((pair) =>
					store.rotateRefreshToken(current.tokenHash, pair, at(1_000)),
				),
			);
			equal(
				answers.filter((one) => one.status === 'rotated').length,
				1,
				'how many of 8 concurrent rotations answered rotated',
			);
			equal(
				answers.filter((one) => one.status === 'reused').length,
				7,
				'how many of 8 concurrent rotations answered reused',
			);
			let stored = 0;
			for (const pair of pairs) {
				if (
					(await store.findRefreshToken(pair.refreshToken.tokenHash)) !== null
				)
					stored += 1;
				if ((await store.findAccessToken(pair.accessToken.tokenHash)) !== null)
					stored += 1;
			}
			equal(stored, 2, 'how many new tokens were stored in all');
		},
	},
	{
		id: 'tokens.rotateAbsent',
		group,
		name: 'answers absent, and writes nothing, for a refresh token that is missing, revoked or lapsed (at the instant it lapses included)',
		async run({ store }) {
			const grant = grantOf();
			const next = {
				accessToken: accessOf(grant, 'n'),
				refreshToken: refreshOf(grant, 'n'),
			};
			const revoked = refreshOf(grant, 'revoked', { revokedAt: at(1) });
			const lapsed = refreshOf(grant, 'lapsed', { expiresAt: at(1_000) });
			await store.insertRefreshToken(revoked);
			await store.insertRefreshToken(lapsed);

			for (const [hash, what] of [
				[hashOf('nobody'), 'a missing token'],
				[revoked.tokenHash, 'a revoked token'],
				[lapsed.tokenHash, 'a lapsed token'],
			] as const) {
				equal(
					await store.rotateRefreshToken(hash, next, at(1_000)),
					{ status: 'absent' },
					`rotateRefreshToken of ${what}`,
				);
			}
			equal(
				await store.findRefreshToken(next.refreshToken.tokenHash),
				null,
				'no refresh token was written',
			);
			equal(
				await store.findAccessToken(next.accessToken.tokenHash),
				null,
				'no access token was written',
			);
			equal(
				(await store.findRefreshToken(lapsed.tokenHash))?.rotatedAt,
				null,
				'a lapsed token is not marked',
			);
		},
	},
	{
		id: 'tokens.rotateJkt',
		group,
		name: 'rotates a DPoP-bound refresh token, and stores the thumbprint on the new pair as written',
		async run({ store }) {
			const grant = grantOf();
			const current = refreshOf(grant, 'one', { jkt: JKT });
			const next = {
				accessToken: accessOf(grant, 'two', { jkt: JKT }),
				refreshToken: refreshOf(grant, 'two', {
					jkt: JKT,
					createdAt: at(5_000),
				}),
			};
			await store.insertRefreshToken(current);
			equal(
				await store.rotateRefreshToken(current.tokenHash, next, at(5_000)),
				{ status: 'rotated', previous: current },
				'rotateRefreshToken answers the previous token with its jkt',
			);
			equal(
				await store.findRefreshToken(next.refreshToken.tokenHash),
				next.refreshToken,
				'the successor refresh token keeps jkt',
			);
			equal(
				await store.findAccessToken(next.accessToken.tokenHash),
				next.accessToken,
				'the new access token keeps jkt',
			);
		},
	},
];
