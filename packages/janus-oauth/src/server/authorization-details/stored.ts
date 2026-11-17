/** A store that drops authorization details would turn a transaction-scoped grant into a broader one. */

import type { OAuthGrantRecord } from '../../store/types';
import { storeName } from '../dpop/bound-store';
import type { ServerContext } from '../options';
import { canonicalAuthorizationDetails } from './canonical';
import type { OAuthAuthorizationDetail } from './types';

/** The canonical text of what a store answered, `''` for none; a value that is no list of details is `null`. */
function textOf(read: unknown): string | null {
	if (read === undefined) return '';
	if (!Array.isArray(read)) return null;
	try {
		return read.length === 0
			? ''
			: canonicalAuthorizationDetails(read as OAuthAuthorizationDetail[]);
	} catch {
		return null;
	}
}

/**
 * After a grant is opened, reads it back and throws a `TypeError` when the
 * store kept other details than `written` (none included): one it dropped,
 * changed, or left from the earlier consent. Costs one read, and only when
 * `written` or the `previous` grant holds details. The message names the
 * store's class and no value.
 */
export async function assertGrantDetailsStored(
	ctx: ServerContext,
	grant: OAuthGrantRecord,
	written: readonly OAuthAuthorizationDetail[],
	previous: OAuthGrantRecord | null,
): Promise<void> {
	if (
		written.length === 0 &&
		(previous?.authorizationDetails ?? []).length === 0
	) {
		return;
	}
	const stored = await ctx.store.findGrant(grant.id);
	const expected =
		written.length === 0 ? '' : canonicalAuthorizationDetails(written);
	if (textOf(stored?.authorizationDetails) !== expected) {
		throw new TypeError(
			`approve: the store (${storeName(ctx)}) did not keep the authorizationDetails of a grant: its upsertGrant and findGrant must set, replace and remove the record's authorizationDetails field`,
		);
	}
}

/**
 * After a pending request is stored, reads it back: a request that lost its
 * details would be approved as a plain scope request. `TypeError` when the
 * store kept others. One read, only when `written` holds details.
 */
export async function assertRequestDetailsStored(
	ctx: ServerContext,
	id: string,
	written: readonly OAuthAuthorizationDetail[],
): Promise<void> {
	if (written.length === 0) return;
	const stored = await ctx.store.findAuthorizationRequest(id);
	if (
		textOf(stored?.authorizationDetails) !==
		canonicalAuthorizationDetails(written)
	) {
		throw new TypeError(
			`authorize: the store (${storeName(ctx)}) did not keep the authorizationDetails of an authorization request: its insertAuthorizationRequest and findAuthorizationRequest must keep the record's authorizationDetails field`,
		);
	}
}
