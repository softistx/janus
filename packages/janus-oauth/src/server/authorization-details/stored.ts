/** A store that drops authorization details would turn a transaction-scoped grant into a broader one. */

import type { OAuthGrantRecord, SecretHash } from '../../store/types';
import { storeName } from '../dpop/bound-store';
import type { ServerContext } from '../options';
import type { MintedTokens } from '../tokens';
import { usableGrant } from '../usable-grant';
import { canonicalAuthorizationDetails } from './canonical';
import type { OAuthAuthorizationDetail } from './types';

/** The canonical text of what a store answered, `''` for none; a value that is no list of details is `null`. */
function textOf(read: unknown): string | null {
	if (read === undefined) return '';
	if (!Array.isArray(read)) return null;
	try {
		return read.length === 0 ? '' : canonicalAuthorizationDetails(read);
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
	where = 'approve',
): Promise<void> {
	if (
		written.length === 0 &&
		(previous?.authorizationDetails ?? []).length === 0
	) {
		return;
	}
	const stored = usableGrant(await ctx.store.findGrant(grant.id), 'findGrant');
	const expected =
		written.length === 0 ? '' : canonicalAuthorizationDetails(written);
	if (textOf(stored?.authorizationDetails) !== expected) {
		throw new TypeError(
			`${where}: the store (${storeName(ctx)}) did not keep the authorizationDetails of a grant: its upsertGrant, restoreGrant and findGrant must set, replace and remove the record's authorizationDetails field`,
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

/**
 * After minted tokens are stored, reads each that carries details back: a
 * token that lost them would be honoured as a plain scoped one at the
 * resource. `TypeError` when the store kept others; one read per token that
 * holds details, none otherwise.
 */
export async function assertTokenDetailsStored(
	ctx: ServerContext,
	pair: MintedTokens['pair'],
): Promise<void> {
	const { accessToken, refreshToken } = pair;
	const wrote = (record: { authorizationDetails?: readonly unknown[] }) =>
		(record.authorizationDetails ?? []).length > 0;
	if (wrote(accessToken)) {
		const stored = await ctx.store.findAccessToken(accessToken.tokenHash);
		if (
			textOf(stored?.authorizationDetails) !==
			textOf(accessToken.authorizationDetails)
		) {
			throw new TypeError(
				`token: the store (${storeName(ctx)}) did not keep the authorizationDetails of an access token: its insertAccessToken and findAccessToken must keep the record's authorizationDetails field`,
			);
		}
	}
	if (refreshToken !== null && wrote(refreshToken)) {
		const stored = await ctx.store.findRefreshToken(refreshToken.tokenHash);
		if (
			textOf(stored?.authorizationDetails) !==
			textOf(refreshToken.authorizationDetails)
		) {
			throw new TypeError(
				`token: the store (${storeName(ctx)}) did not keep the authorizationDetails of a refresh token: its insertRefreshToken, rotateRefreshToken and findRefreshToken must keep the record's authorizationDetails field`,
			);
		}
	}
}

/**
 * After a device authorization is stored, reads it back by its user code: a
 * record that lost its details would be approved as a plain scope request.
 * `TypeError` when the store kept others, prefixed by `where` (the caller).
 * One read, only when `written` holds details.
 */
export async function assertDeviceDetailsStored(
	ctx: ServerContext,
	userCodeHash: SecretHash,
	written: readonly OAuthAuthorizationDetail[],
	where = 'authorizeDevice',
): Promise<void> {
	if (written.length === 0) return;
	const stored = await ctx.store.findDeviceAuthorization?.(userCodeHash);
	if (
		textOf(stored?.authorizationDetails) !==
		canonicalAuthorizationDetails(written)
	) {
		throw new TypeError(
			`${where}: the store (${storeName(ctx)}) did not keep the authorizationDetails of a device authorization: its insertDeviceAuthorization and findDeviceAuthorization must keep the record's authorizationDetails field`,
		);
	}
}
