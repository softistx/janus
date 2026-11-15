/** The re-check the token grants make before they mint: grant standing, user active, scopes capped. */

import { OAuthError } from './errors';
import type { ServerContext } from './options';

/**
 * The scopes a record may still open: those it carries that the standing grant
 * still allows. Throws `invalid_grant` when the grant is gone or revoked, the
 * user is gone or inactive, or no scope is left (a narrower re-consent).
 */
export async function standingScopes(
	ctx: ServerContext,
	record: {
		readonly grantId: string;
		readonly userId: string;
		readonly scopes: readonly string[];
	},
	what: 'code' | 'token' | 'device authorization',
): Promise<string[]> {
	const failed = (description: string) =>
		new OAuthError('invalid_grant', description);
	const grant = await ctx.store.findGrant(record.grantId);
	if (grant === null || grant.revokedAt !== null) {
		throw failed('the grant was revoked');
	}
	const user = await ctx.auth.findUser(record.userId);
	if (user === null || !user.active)
		throw failed('the user is gone or inactive');
	const scopes = record.scopes.filter((s) => grant.scopes.includes(s));
	if (scopes.length === 0) {
		throw failed(`the grant no longer allows any scope of this ${what}`);
	}
	return scopes;
}
