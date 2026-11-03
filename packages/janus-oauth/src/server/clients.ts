/** Finding the client of an `/authorize` request: the store first, then its metadata document. */

import {
	ClientMetadataError,
	isMetadataClientId,
} from '../registration/metadata';
import type { OAuthClientRecord } from '../store/types';
import { OAuthError } from './errors';
import type { ServerContext } from './options';

/**
 * The client `clientId` names, or `null` when it is unknown.
 *
 * A registered client is the store's. A `client_id` that is a metadata
 * document URL is the store's record while it is fresh (`expiresAt`), else
 * the document is fetched again and stored. A document that cannot be used is
 * `invalid_client`, without saying why (`cause` holds the reason for your
 * logs): the caller is anonymous, and the reason would map the network.
 * A refetch that fails does not fall back to the stale record: a client that
 * withdrew a redirect URI is not served from the past.
 */
export async function resolveClient(
	ctx: ServerContext,
	clientId: string,
): Promise<OAuthClientRecord | null> {
	const stored = await ctx.store.findClient(clientId);
	if (stored !== null && stored.source === 'registered') return stored;
	if (ctx.fetchMetadata === null || !isMetadataClientId(clientId)) {
		return stored?.source === 'metadata' ? null : stored;
	}
	const now = ctx.clock.now();
	if (stored?.expiresAt != null && stored.expiresAt > now) return stored;
	try {
		const fetched = await ctx.fetchMetadata(clientId, now);
		await ctx.store.upsertClient(fetched);
		return fetched;
	} catch (error) {
		if (error instanceof ClientMetadataError) {
			throw new OAuthError(
				'invalid_client',
				'the client metadata document could not be fetched or is not valid',
				{ cause: error },
			);
		}
		throw error;
	}
}
