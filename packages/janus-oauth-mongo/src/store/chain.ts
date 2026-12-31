/** The `chainRevocation` capability: refresh tokens first, then access tokens. */

import type { OAuthChainRevocation } from '@softistx/janus-oauth';
import { run } from '../translate';
import type { StoreContext } from './context';
import { where } from './scope';

/** Passes before giving up on a chain that keeps growing. */
const PASSES = 10;

export function chainStore({
	collections,
	partition,
}: StoreContext): Required<OAuthChainRevocation> {
	const { access, refresh } = collections;
	return {
		revokeTokenChain: ({ grantId, chainId }, at) =>
			run('revokeTokenChain', async () => {
				// No chain matches only no chain: never `null`, never every chain.
				const open = {
					...where(partition),
					grantId,
					chainId: chainId ?? { $exists: false },
					revokedAt: null,
				};
				const stamp = { $set: { revokedAt: new Date(at.getTime()) } };
				let accessTokens = 0;
				let refreshTokens = 0;
				// A rotation committed during a pass leaves a successor the next one closes.
				for (let pass = 0; pass < PASSES; pass += 1) {
					const spent = await refresh.updateMany(open, stamp);
					const opened = await access.updateMany(open, stamp);
					refreshTokens += spent.modifiedCount;
					accessTokens += opened.modifiedCount;
					if (spent.modifiedCount + opened.modifiedCount === 0) break;
				}
				const standing = {
					...where(partition),
					grantId,
					revokedAt: null,
					expiresAt: { $gt: at },
				};
				const live = await access.countDocuments(standing);
				const unspent = await refresh.countDocuments({
					...standing,
					rotatedAt: null,
				});
				return { accessTokens, refreshTokens, standing: live + unspent };
			}),
	};
}
