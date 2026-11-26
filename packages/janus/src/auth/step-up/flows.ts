/**
 * A step-up: a signed-in user proving again who they are before a sensitive
 * action, with a code sent by e-mail — or from their app, when their second
 * factor is active — and **the session they are on stamped as freshly
 * confirmed**. It opens no session: its `authenticatedAt` moves, which is
 * what a route checks with `assertFresh`.
 *
 * The same six digits, challenge and five attempts as a sign-in code, on a
 * token kind of its own: a sign-in code never confirms an action, nor an
 * action's code signs anyone in.
 */

import { TokenError } from '../../errors/janus-error';
import type { At } from '../at';
import { isPhoneAddress, type ResolvedType } from '../config';
import type { AnyUser, Context } from '../context';
import { countCodeAttempt, unknownChallenge } from '../one-time';
import { requirePasskeys } from '../passkeys/wiring';
import type { UserRecord } from '../port/types';
import { AMR, mergeAmr } from '../sessions/amr';
import { toSession } from '../sessions/open-session';
import type {
	RequestLike,
	Session,
	StepUpApi,
	StepUpByApp,
	StepUpByEmail,
	StepUpPasskeyApi,
} from '../types';
import { type CountedStepUp, checkCode } from './codes';
import { openStepUp } from './open';
import { checkPasskey } from './passkey';
import { stepUpRequest } from './request';

/** The step-up of one user type. */
export function stepUpFlows(
	context: Context,
	type: ResolvedType,
	at: At,
): (StepUpApi<AnyUser, StepUpByEmail<AnyUser> | StepUpByApp<AnyUser>> &
	StepUpPasskeyApi<AnyUser>)['stepUp'] {
	return {
		request: stepUpRequest(context, type, at),

		async confirm(request, challenge, code) {
			const where = at('stepUp.confirm');
			return confirmStepUp(
				context,
				type,
				request,
				String(challenge),
				where,
				// A challenge without a code hash is the app's (TOTP); the rest were e-mailed.
				(counted) =>
					counted.token.codeHash === null ? AMR.appCode : AMR.oneTimeCode,
				(user, counted) =>
					checkCode(context, type, user, counted, String(code), where),
			);
		},

		async confirmPasskey(request, challenge, assertion) {
			const where = at('stepUp.confirmPasskey');
			// Before any attempt is counted: a wiring mistake costs the user nothing.
			requirePasskeys(context, where);
			return confirmStepUp(
				context,
				type,
				request,
				String(challenge),
				where,
				() => AMR.passkeySecondFactor,
				(user, counted) =>
					checkPasskey(context, type, user, counted, assertion, where),
			);
		},
	};
}

/**
 * Counts the attempt first — a guess that fails for any reason has still
 * cost one — then refuses a phone's challenge, reads the session and the user, runs `check` (a code, or a
 * passkey's assertion) and stamps the session.
 */
async function confirmStepUp(
	context: Context,
	type: ResolvedType,
	request: RequestLike,
	secret: string,
	where: string,
	methods: (counted: CountedStepUp) => readonly string[],
	check: (user: UserRecord, counted: CountedStepUp) => Promise<void>,
): Promise<Session> {
	const { token, attemptsLeft } = await countCodeAttempt(
		context,
		secret,
		'stepUp',
		where,
		type.name,
	);
	// A change of phone's challenge — its address is the new number — is
	// confirmed by `changePhone.confirm` alone, never by a step-up: its attempt
	// is counted all the same.
	if (isPhoneAddress(token.address)) {
		throw await unknownChallenge(context, token, secret, where);
	}
	const { session, user } = await openStepUp(
		context,
		type,
		request,
		token,
		secret,
		where,
	);

	const counted = { token, secret, attemptsLeft };
	await check(user, counted);

	const confirmed = await context.store.sessions.reauthenticateSession(
		session.id,
		context.clock.now(),
		mergeAmr(session.amr, methods(counted)),
	);
	// Revoked while the code was checked: signed out, and never brought back.
	if (confirmed === null) {
		throw new TokenError(
			'TOKEN_UNKNOWN',
			`${where}: the session was signed out while the code was checked`,
			{ operation: where },
		);
	}
	return toSession(confirmed);
}
