import {
	SecondFactorError,
	UnsupportedError,
	UserInactiveError,
} from '../../errors/janus-error';
import type { At } from '../at';
import type { ResolvedType } from '../config';
import { type Context, findRecord } from '../context';
import { refuseUnusable, unknownOneTime } from '../one-time';
import { assertionOptions } from '../passkeys/assertion-options';
import { requirePasskeys } from '../passkeys/wiring';
import { hashSecret } from '../secrets';
import { isActive } from './factor';

/**
 * Rebuilds the passkey options of a second-factor challenge already issued,
 * **read-only**: the challenge is looked up, not counted and not spent, and
 * the options are derived from its secret exactly as `signIn` made them — so
 * the assertion built on them confirms the same challenge.
 *
 * Refused as `confirmPasskey` would refuse the challenge — `TOKEN_UNKNOWN`,
 * `TOKEN_SPENT`, `TOKEN_EXPIRED` — but without costing it an attempt, and
 * `SECOND_FACTOR_NOT_ENROLLED` for a user who holds no passkey.
 */
export async function passkeyOptionsOf(
	context: Context,
	type: ResolvedType,
	challenge: string,
	at: At,
): Promise<Readonly<Record<string, unknown>>> {
	const where = at('secondFactor.passkeyOptions');
	// Before anything is read: a wiring mistake is not the visitor's.
	requirePasskeys(context, where);
	const find = context.store.tokens.findToken;
	if (find === undefined) {
		throw new UnsupportedError(
			`${where}: store.tokens does not implement the optional findToken — a challenge cannot be re-read without counting an attempt`,
			{ slot: 'tokens', operation: 'findToken' },
		);
	}
	const secret = String(challenge);
	const token = await find.call(
		context.store.tokens,
		hashSecret(secret),
		'secondFactor',
	);
	refuseUnusable(token, context.clock.now(), where, 'challenge');

	// A user gone since, or of another type, is as good as no challenge.
	const record = await findRecord(context, token.userId, type.name);
	if (record === null) throw unknownOneTime(where, 'challenge');
	if (!record.active) {
		throw new UserInactiveError(`${where}: the user is inactive`, {
			userId: record.id,
			userType: type.name,
		});
	}
	const options = isActive(record.secondFactor)
		? await assertionOptions(context, record.id, 'secondFactor', secret, where)
		: null;
	if (options === null) {
		throw new SecondFactorError(
			'SECOND_FACTOR_NOT_ENROLLED',
			`${where}: the user holds no passkey for this challenge`,
			{ operation: where, userId: record.id, userType: type.name },
		);
	}
	return options;
}
