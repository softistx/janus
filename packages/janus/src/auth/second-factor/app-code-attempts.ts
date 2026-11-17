import { StoreConflict, TokenError } from '../../errors/janus-error';
import type { Context } from '../context';
import { derivedKey, keyedHash } from '../derived-keys';
import { CODE_ATTEMPTS, countInWindow } from '../one-time';
import type { UserRecord } from '../port/types';
import type { Sealer } from '../sealing';
import { hashSecret } from '../secrets';

/**
 * The attempts at an app's code outside a sign-in — `regenerateRecoveryCodes`
 * and a step-up confirmed with the app — counted by the store, in one count
 * both share: the same {@link CODE_ATTEMPTS} a challenge takes, per user and
 * per window, so a stolen session cannot guess the app's code at leisure,
 * nor buy more guesses by switching from one to the other.
 *
 * Counted in an attempt window (`../one-time/window.ts`): a `secondFactor`
 * token named by a keyed hash of what the count is for, so nobody without
 * the sealing keys can name it — nor redeem it as a challenge.
 *
 * What it is for decides when it starts again: the **window**, a fixed
 * {@link APP_CODE_WINDOW_MS} slice of the clock, and the factor's
 * `lastStep`, which **any code accepted** moves — a regenerate that
 * succeeded starts the count again, and so does a sign-in finished with the
 * app.
 *
 * {@link countSignInCodeAttempt} is the same count for `signIn`'s second step
 * (`confirm`, `recover`), in a window of its own.
 *
 * Writing a password spends every `secondFactor` token of the user, this one
 * included. So a spent link **carries** its attempts on to the next — a
 * password written between guesses buys none.
 */

/** How long the attempts of one window last: fifteen minutes. */
export const APP_CODE_WINDOW_MS = 15 * 60_000;

/**
 * What the key is derived for: never the key that seals a secret itself.
 * Named after the first flow that counted, and kept: renamed, every count
 * in progress would start over.
 */
const PURPOSE = 'janus/second-factor/regenerate-attempts/v1';

/**
 * What the key is derived for the sign-in's account count. A key of its own:
 * a stolen session guessing at regenerate never spends the sign-in's budget,
 * nor the other way round.
 */
const SIGN_IN_PURPOSE = 'janus/second-factor/sign-in-attempts/v1';

/** A link's token hash: its secret is never given out, nor stored. */
function linkHash(
	sealer: Sealer,
	record: UserRecord,
	purpose: string,
	window: number,
	link: number,
): string {
	const parts = [
		record.id,
		String(window),
		String(record.secondFactor?.lastStep ?? ''),
		String(link),
	];
	// The first key is always held: resolveSealer names it from the keys.
	const key = derivedKey(sealer, purpose) as Buffer;
	return hashSecret(keyedHash(key, parts).toString('base64url'));
}

/** What one count is for: its key, window and limit. */
interface Counting {
	readonly purpose: string;
	readonly windowMs: number;
	readonly limit: number;
}

/**
 * Counts one attempt at the app's code — to regenerate the user's recovery
 * codes, or to confirm a step-up — before the code is compared, and
 * answers how many are left. Past the last one, it refuses — the right
 * code included — until the window ends, with `reason: 'throttled'` and
 * `retryAfter`, the seconds until it does, as a sign-in's throttle does.
 */
export function countAppCodeAttempt(
	context: Context,
	sealer: Sealer,
	record: UserRecord,
	where: string,
): Promise<number> {
	return countAccountAttempt(context, sealer, record, where, {
		purpose: PURPOSE,
		windowMs: APP_CODE_WINDOW_MS,
		limit: CODE_ATTEMPTS,
	});
}

/**
 * Counts one code tried at `signIn`'s second step — `confirm` or `recover`,
 * on any challenge of the account — before it is compared, in the account's
 * own window (`secondFactor.throttle`), apart from the app-code one. Refuses
 * past the limit as {@link countAppCodeAttempt} does. Nothing is counted
 * with the throttle off. A code accepted moves the factor's `lastStep`, and
 * the count starts again, as it does for the app-code window.
 */
export async function countSignInCodeAttempt(
	context: Context,
	sealer: Sealer,
	record: UserRecord,
	where: string,
): Promise<void> {
	const throttle = context.config.secondFactor?.throttle;
	if (throttle === null || throttle === undefined) return;
	await countAccountAttempt(context, sealer, record, where, {
		purpose: SIGN_IN_PURPOSE,
		windowMs: throttle.windowMs,
		limit: throttle.attempts,
	});
}

/** `15-minute`, or whole seconds when the window is not whole minutes. */
function windowLabel(windowMs: number): string {
	return windowMs % 60_000 === 0
		? `${windowMs / 60_000}-minute`
		: `${Math.ceil(windowMs / 1000)}-second`;
}

async function countAccountAttempt(
	context: Context,
	sealer: Sealer,
	record: UserRecord,
	where: string,
	{ purpose, windowMs, limit }: Counting,
): Promise<number> {
	const { attempts, endsAt } = await countInWindow(context, {
		windowMs,
		spent: 'carry',
		userId: record.id,
		linkHash: (window, link) => linkHash(sealer, record, purpose, window, link),
		// Gone right after it was stored: the user was deleted meanwhile.
		vanished: () =>
			new StoreConflict(
				'version',
				`${where}: the user changed while the code was checked — read it again and retry`,
				{
					userId: record.id,
					expectedVersion: record.version,
					operation: where,
				},
			),
	});
	if (attempts > limit) {
		throw new TokenError(
			'CODE_INVALID',
			`${where}: too many codes tried — wait for the next ${windowLabel(windowMs)} window`,
			{
				operation: where,
				userId: record.id,
				userType: record.type,
				attemptsLeft: 0,
				reason: 'throttled',
				retryAfter: Math.max(
					1,
					Math.ceil((endsAt - context.clock.now().getTime()) / 1000),
				),
			},
		);
	}
	return limit - attempts;
}
