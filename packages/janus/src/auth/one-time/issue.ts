/**
 * Issuing a one-time token — a link's, or a challenge carrying a code for a
 * person to type. The secret is given back once; the store holds its hash.
 */

import { randomInt } from 'node:crypto';
import type { Context } from '../context';
import type { TokenKind } from '../port/types';
import { hashSecret, mintSecret } from '../secrets';
import { hashCode } from './codes';

interface OneTimeRequest {
	readonly kind: TokenKind;
	readonly userId: string;
	readonly address: string;
	readonly ttlMs: number;
	/** The methods a second-factor challenge's first factor proved; kept only when there are some. */
	readonly amr?: readonly string[];
	/**
	 * The secret to issue under, minted beforehand — a sign-in code's
	 * challenge, handed to the visitor by `prepare` before the lookup. A
	 * fresh one by default.
	 */
	readonly secret?: string;
	/** What scopes the code's hash (`hashCode`), for a code only one flow may confirm. Issued with a code only. */
	readonly codeScope?: string;
}

/**
 * Issues a one-time token: 32 random bytes, given back once, and only their
 * hash stored.
 */
export async function issueOneTime(
	context: Context,
	token: OneTimeRequest & {
		/**
		 * What the token is bound to, stored as its `codeHash`: `changeEmail`
		 * binds the address it replaces. `null` by default.
		 */
		readonly boundHash?: string;
	},
): Promise<{ readonly secret: string; readonly expiresAt: Date }> {
	return insertOneTime(context, token, null, token.boundHash ?? null);
}

/**
 * Issues a one-time token with a six-digit code for a person to type: the
 * token is the challenge, and only the code's hash is stored, keyed by it.
 */
export async function issueCode(
	context: Context,
	token: OneTimeRequest,
): Promise<{
	readonly secret: string;
	readonly expiresAt: Date;
	readonly code: string;
}> {
	const code = String(randomInt(1_000_000)).padStart(6, '0');
	return { ...(await insertOneTime(context, token, code, null)), code };
}

async function insertOneTime(
	context: Context,
	token: OneTimeRequest,
	code: string | null,
	boundHash: string | null,
): Promise<{ readonly secret: string; readonly expiresAt: Date }> {
	const now = context.clock.now();
	const secret = token.secret ?? mintSecret();
	const expiresAt = new Date(now.getTime() + token.ttlMs);

	await context.store.tokens.insertToken({
		tokenHash: hashSecret(secret),
		kind: token.kind,
		userId: token.userId,
		address: token.address,
		...(token.amr === undefined || token.amr.length === 0
			? {}
			: { amr: [...token.amr] }),
		codeHash:
			code === null ? boundHash : hashCode(secret, code, token.codeScope),
		attempts: 0,
		expiresAt,
		spentAt: null,
		createdAt: now,
	});
	return { secret, expiresAt };
}
