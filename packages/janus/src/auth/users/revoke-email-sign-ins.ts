import { isStorable } from '../../stores/storable';
import { normalizeEmail, type ResolvedType } from '../config';
import { type Context, holderOfEmail } from '../context';
import { emailSignUpHolder, spendEmailSignIns } from '../email-sign-up-tokens';
import type { RevokeEmailSignInsApi } from '../types';

/**
 * `revokeEmailSignIns` for one user type: every unspent code and link of an
 * address, its user's and those sent before it had one. Spent whatever the
 * type's `signUp` says today, so turning it back on revives nothing.
 */
export function revokeEmailSignInsFlows(
	context: Context,
	type: ResolvedType,
): RevokeEmailSignInsApi {
	return {
		async revokeEmailSignIns(email) {
			// As a request reads it, so no spelling it mails for is missed.
			const address = normalizeEmail(String(email));
			// No store keeps such an address, so nothing was ever sent to it.
			if (!isStorable(address)) return;
			const record = await holderOfEmail(context, type, address);
			const waiting = emailSignUpHolder(context, type, address);
			// Nobody: the sign-up holder stands in, and the store is written alike.
			await spendEmailSignIns(context, [record?.id ?? waiting, waiting]);
		},
	};
}
