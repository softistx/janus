/** The `chainRevocation` capability: refresh tokens first, then access tokens. */

import type { OAuthChainRevocation, OAuthTokenChain } from '../types';
import type { MemoryContext } from './context';

/** Passes before giving up on a chain that keeps growing. */
const PASSES = 10;

interface Held {
	readonly grantId: string;
	readonly chainId?: string;
	readonly revokedAt: Date | null;
}

/** Revokes the open records of the chain, and counts them. */
function close<V extends Held>(
	map: Map<string, V>,
	{ grantId, chainId }: OAuthTokenChain,
	at: Date,
): number {
	let closed = 0;
	for (const [key, record] of map) {
		if (record.grantId !== grantId || record.chainId !== chainId) continue;
		if (record.revokedAt !== null) continue;
		map.set(key, { ...record, revokedAt: new Date(at.getTime()) });
		closed += 1;
	}
	return closed;
}

/** The grant's tokens that still give access at `at`, whatever their chain. */
function standingTokens(
	{ access, refresh }: MemoryContext,
	grantId: string,
	at: Date,
): number {
	const stands = (record: Held & { readonly expiresAt: Date }) =>
		record.grantId === grantId &&
		record.revokedAt === null &&
		record.expiresAt.getTime() > at.getTime();
	return (
		[...access.values()].filter(stands).length +
		[...refresh.values()].filter((r) => r.rotatedAt === null && stands(r))
			.length
	);
}

export function chainStore(
	state: MemoryContext,
): Required<OAuthChainRevocation> {
	return {
		async revokeTokenChain(chain, at) {
			let accessTokens = 0;
			let refreshTokens = 0;
			for (let pass = 0; pass < PASSES; pass += 1) {
				const refresh = close(state.refresh, chain, at);
				const access = close(state.access, chain, at);
				refreshTokens += refresh;
				accessTokens += access;
				if (refresh + access === 0) break;
			}
			const standing = standingTokens(state, chain.grantId, at);
			return { accessTokens, refreshTokens, standing };
		},
	};
}
