/**
 * Signed, expiring tokens: what `signToken` and `verifyToken` refuse at compile
 * time. Cases 199 to 206 of the two hundred and twenty-three — see `fixtures.ts`. The
 * shapes that must keep compiling follow.
 */

import type { VerifiedToken } from '../../../src/index';
import { fixedClock, signToken, verifyToken } from '../../../src/index';

const keys = [
	{ id: 'k1', key: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=' },
];

export function signedTokens() {
	// ── 199. A duration with an unknown unit ──────────────────────────────
	// @ts-expect-error expiresIn is a number of ms or "15m": "15x" has no unit
	signToken(keys, 'p', 1, { expiresIn: '15x' });

	// ── 200. A duration with no unit ──────────────────────────────────────
	// @ts-expect-error expiresIn "15" has no unit: write "15m" or pass milliseconds
	signToken(keys, 'p', 1, { expiresIn: '15' });

	// ── 201. No expiry ────────────────────────────────────────────────────
	// @ts-expect-error a token without an expiry would never stop verifying
	signToken(keys, 'p', 1, {});

	// ── 202. Keys written as one string ───────────────────────────────────
	// @ts-expect-error keys is a list of { id, key }: parseSealingKeys makes it from a string
	signToken('k1:AAAA', 'p', 1, { expiresIn: '15m' });

	// ── 203. A key entry without id and key ───────────────────────────────
	// @ts-expect-error every entry needs an id and a key
	signToken([{ secret: 'x' }], 'p', 1, { expiresIn: '15m' });

	// ── 204. A purpose that is not a string ───────────────────────────────
	// @ts-expect-error purpose names what the token is for: a string
	signToken(keys, 42, 1, { expiresIn: '15m' });

	// ── 205. A token that is not a string ─────────────────────────────────
	// @ts-expect-error the token is the string signToken returned
	verifyToken(keys, 'p', { token: 'v1.k1.a.b' });

	// ── 206. A misspelled option ──────────────────────────────────────────
	// @ts-expect-error the option is `clock`, not `clok`
	verifyToken(keys, 'p', 'v1.k1.a.b', { clok: fixedClock(0) });

	// ── Allowed ───────────────────────────────────────────────────────────
	signToken(keys, 'p', { file: 'a.pdf' }, { expiresIn: '15m' });
	signToken(keys, 'p', 'x', { expiresIn: 60_000, clock: fixedClock(0) });
	const out: VerifiedToken<{ file: string }> | null = verifyToken<{
		file: string;
	}>(keys, 'p', 'v1.k1.a.b');
	if (out !== null) {
		const file: string = out.payload.file;
		const resign: boolean = out.needsResign;
		const at: Date = out.expiresAt;
		return [file, resign, at];
	}
	return null;
}
