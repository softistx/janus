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
import type { ResolvedType } from '../config';
import type { AnyUser, Context } from '../context';
import { countCodeAttempt, unknownChallenge } from '../one-time';
import { requirePasskeys } from '../passkeys/wiring';
import type { UserRecord } from '../port/types';
import { toSession } from '../sessions/open-session';
import type {
	RequestLike,
	Session,
	StepUpApi,
	StepUpByApp,
	StepUpByEmail,
	StepUpByPasskey,
	StepUpPasskeyApi,
	UserRef,
} from '../types';
import { type CountedStepUp, checkAppCode, checkEmailedCode } from './codes';
import { openStepUp } from './open';
import { checkPasskey, PASSKEY_MARK } from './passkey';
import { type IssuedStepUp, requestStepUp } from './request';

/** The step-up of one user type. */
export function stepUpFlows(
	context: Context,
	type: ResolvedType,
	at: At,
): (StepUpApi<AnyUser, StepUpByEmail<AnyUser> | StepUpByApp<AnyUser>> &
	StepUpPasskeyApi<AnyUser>)['stepUp'] {
	function request(
		user: UserRef,
	): Promise<StepUpByEmail<AnyUser> | StepUpByApp<AnyUser>>;
	function request(
		user: UserRef,
		options: { readonly via: 'passkey' },
	): Promise<StepUpByPasskey<AnyUser>>;
	function request(
		user: UserRef,
		options?: { readonly via: 'passkey' },
	): Promise<IssuedStepUp> {
		return requestStepUp(
			context,
			type,
			user,
			at('stepUp.request'),
			options?.via === 'passkey' ? 'passkey' : undefined,
		);
	}

	return {
		request,

		async confirm(request, challenge, code) {
			const where = at('stepUp.confirm');
			return confirmStepUp(
				context,
				type,
				request,
				String(challenge),
				where,
				async (user, counted) => {
					const { token } = counted;
					// A passkey's challenge is confirmed by an assertion alone.
					if (token.address === PASSKEY_MARK) {
						throw await unknownChallenge(context, token, counted.secret, where);
					}
					// No code hash: the challenge was issued for the user's app.
					if (token.codeHash === null) {
						await checkAppCode(
							context,
							type,
							user,
							counted,
							String(code),
							where,
						);
					} else {
						await checkEmailedCode(
							context,
							type,
							user,
							counted,
							String(code),
							where,
						);
					}
				},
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
				(user, counted) =>
					checkPasskey(context, type, user, counted, assertion, where),
			);
		},
	};
}

/**
 * Counts the attempt first — a guess that fails for any reason has still
 * cost one — then reads the session and the user, runs `check` (a code, or a
 * passkey's assertion) and stamps the session.
 */
async function confirmStepUp(
	context: Context,
	type: ResolvedType,
	request: RequestLike,
	secret: string,
	where: string,
	check: (user: UserRecord, counted: CountedStepUp) => Promise<void>,
): Promise<Session> {
	const { token, attemptsLeft } = await countCodeAttempt(
		context,
		secret,
		'stepUp',
		where,
		type.name,
	);
	const { session, user } = await openStepUp(
		context,
		type,
		request,
		token,
		secret,
		where,
	);

	await check(user, { token, secret, attemptsLeft });

	const confirmed = await context.store.sessions.reauthenticateSession(
		session.id,
		context.clock.now(),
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
