import { equal } from '../../assert';
import {
	awkwardDetails,
	keepsDetails,
	lacksDetails,
	narrowerDetails,
	scribble,
} from '../../details-fixtures';
import { accessOf, at, grantOf, refreshOf } from '../../fixtures';
import type { OAuthStoreCase } from '../../types';

const group = 'tokens';

export const tokenDetailsCases: readonly OAuthStoreCase[] = [
	{
		id: 'tokens.authorizationDetailsRoundTrip',
		group,
		name: 'answers the authorization details of an access token and of a refresh token as written, deep-copied, and none when they had none',
		async run({ store }) {
			const grant = grantOf();
			const accessDetails = awkwardDetails();
			const refreshDetails = awkwardDetails();
			const access = accessOf(grant, 'details', {
				authorizationDetails: accessDetails,
			});
			const refresh = refreshOf(grant, 'details', {
				authorizationDetails: refreshDetails,
			});
			await store.insertAccessToken(access);
			await store.insertRefreshToken(refresh);
			scribble(accessDetails);
			scribble(refreshDetails);
			await keepsDetails(
				() => store.findAccessToken(access.tokenHash),
				awkwardDetails(),
				'findAccessToken',
			);
			await keepsDetails(
				() => store.findRefreshToken(refresh.tokenHash),
				awkwardDetails(),
				'findRefreshToken',
			);
			await store.revokeAccessToken(access.tokenHash, at(5));
			await store.revokeRefreshToken(refresh.tokenHash, at(5));
			equal(
				(await store.findAccessToken(access.tokenHash))?.authorizationDetails,
				awkwardDetails(),
				'a revoked access token keeps them',
			);
			equal(
				(await store.findRefreshToken(refresh.tokenHash))?.authorizationDetails,
				awkwardDetails(),
				'a revoked refresh token keeps them',
			);
			const plainAccess = accessOf(grant, 'plain');
			const plainRefresh = refreshOf(grant, 'plain');
			await store.insertAccessToken(plainAccess);
			await store.insertRefreshToken(plainRefresh);
			lacksDetails(
				await store.findAccessToken(plainAccess.tokenHash),
				'an access token without details',
			);
			lacksDetails(
				await store.findRefreshToken(plainRefresh.tokenHash),
				'a refresh token without details',
			);
		},
	},
	{
		id: 'tokens.rotateAuthorizationDetails',
		group,
		name: 'rotates a refresh token: the new pair stores its own authorization details as given, which may be narrower or none, and the old token keeps its own',
		async run({ store }) {
			const grant = grantOf();
			const current = refreshOf(grant, 'one', {
				authorizationDetails: awkwardDetails(),
			});
			const next = {
				accessToken: accessOf(grant, 'two', {
					authorizationDetails: narrowerDetails(),
				}),
				refreshToken: refreshOf(grant, 'two', {
					createdAt: at(5_000),
					authorizationDetails: narrowerDetails(),
				}),
			};
			await store.insertRefreshToken(current);
			const rotation = await store.rotateRefreshToken(
				current.tokenHash,
				next,
				at(5_000),
			);
			equal(
				rotation.status === 'rotated'
					? rotation.previous.authorizationDetails
					: 'not rotated',
				awkwardDetails(),
				'rotateRefreshToken answers the old token with its details',
			);
			await keepsDetails(
				() => store.findRefreshToken(current.tokenHash),
				awkwardDetails(),
				'the old token, rotated',
			);
			await keepsDetails(
				() => store.findRefreshToken(next.refreshToken.tokenHash),
				narrowerDetails(),
				'the new refresh token',
			);
			await keepsDetails(
				() => store.findAccessToken(next.accessToken.tokenHash),
				narrowerDetails(),
				'the new access token',
			);

			const bare = refreshOf(grant, 'three', {
				authorizationDetails: awkwardDetails(),
			});
			const bareNext = {
				accessToken: accessOf(grant, 'four'),
				refreshToken: refreshOf(grant, 'four', { createdAt: at(6_000) }),
			};
			await store.insertRefreshToken(bare);
			await store.rotateRefreshToken(bare.tokenHash, bareNext, at(6_000));
			lacksDetails(
				await store.findRefreshToken(bareNext.refreshToken.tokenHash),
				'a successor rotated in without details',
			);
			lacksDetails(
				await store.findAccessToken(bareNext.accessToken.tokenHash),
				'an access token rotated in without details',
			);
		},
	},
];
