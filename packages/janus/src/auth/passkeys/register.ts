/** `passkeys.register`: spends the challenge, verifies the response, stores the passkey. */

import { NotFoundError, PasskeyError } from '../../errors/janus-error';
import type { ResolvedType } from '../config';
import { type Context, getRecord } from '../context';
import { emit } from '../events';
import { spendOneTime, unknownOneTime } from '../one-time';
import { assertFresh } from '../sessions/fresh';
import type { Authenticated, Passkey } from '../types';
import { commitPasskey, limitReached } from './commit';
import { checkName } from './name';
import { assertCanHold } from './registration-options';
import { toPasskey } from './view';
import { requirePasskeys } from './wiring';

interface Input {
	readonly challenge: unknown;
	readonly response: unknown;
	readonly name: unknown;
}

export async function registerPasskey(
	context: Context,
	type: ResolvedType,
	current: Authenticated<{ readonly id: string; readonly type: string }>,
	input: Input,
	where: string,
): Promise<Passkey> {
	const { settings, store } = requirePasskeys(context, where);
	const userId = sessionUserId(current, type, where);
	assertFresh(current, settings.freshWithinMs, context.clock);
	// Before anything is spent: a bad name costs the user nothing.
	const name = checkName(input?.name, where);
	const challenge = input?.challenge;
	if (typeof challenge !== 'string' || challenge === '') {
		throw unknownOneTime(where, 'challenge');
	}

	// Before the challenge is spent: a user at the cap loses nothing.
	if ((await store.listUserPasskeys(userId)).length >= settings.maxPerUser) {
		throw limitReached(settings.maxPerUser, userId, where);
	}

	const token = await spendOneTime(
		context,
		challenge,
		'passkeyRegistration',
		where,
		'challenge',
	);
	// Another user's challenge is no challenge at all.
	if (token.userId !== userId) throw unknownOneTime(where, 'challenge');

	const user = await getRecord(context, userId, type.name, where);
	assertCanHold(user, type, where, settings.firstFactor);

	const verified = await settings.verifier.verifyRegistration({
		rp: settings.rp,
		response: input.response,
		expectedChallenge: challenge,
	});
	if (!verified.ok) {
		throw new PasskeyError(
			'PASSKEY_INVALID',
			`${where}: the browser's response did not verify (${verified.reason}) — ask for new options`,
			{ userId, userType: type.name, reason: verified.reason },
		);
	}

	const now = context.clock.now();
	const held = await commitPasskey(
		context,
		type,
		{ user, verified, name, now },
		where,
	);

	await emit(context, 'user.passkeyAdded', user, now, {
		passkey: { credentialId: held.credentialId, name: held.name },
	});
	return toPasskey(held);
}

/** The session's user id, refused when it is not of this type. */
export function sessionUserId(
	current: Authenticated<{ readonly id: string; readonly type: string }>,
	type: ResolvedType,
	where: string,
): string {
	const user: unknown = current?.user;
	const id = (user as { id?: unknown } | null)?.id;
	const kind = (user as { type?: unknown } | null)?.type;
	if (typeof id !== 'string' || kind !== type.name) {
		throw new NotFoundError(`${where}: no ${type.name} has this id`, {
			operation: where,
		});
	}
	return id;
}
