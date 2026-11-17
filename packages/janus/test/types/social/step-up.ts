/**
 * Per-request step-up on `social.start`: an `acrValues` that is not a list, a
 * `maxAge` that is not seconds, a step-up that asks for nothing, a key that is
 * neither. Cases S12 to S15, numbered on from `mistakes.ts`.
 */

import { one } from './fixtures';

async function stepUpMistakes() {
	// ── S12. An acrValues that is a string, not a list ────────────────────
	void one.social.start({
		provider: 'google',
		// @ts-expect-error `acrValues` is an array of strings
		stepUp: { acrValues: 'mfa' },
	});

	// ── S13. A maxAge that is not a number of seconds ─────────────────────
	void one.social.start({
		provider: 'google',
		// @ts-expect-error `maxAge` is seconds, a number
		stepUp: { maxAge: '5m' },
	});

	// ── S14. A step-up that asks for nothing ──────────────────────────────
	void one.social.start({
		provider: 'google',
		// @ts-expect-error give acrValues, maxAge or both
		stepUp: {},
	});

	// ── S15. A step-up key that is neither ────────────────────────────────
	void one.social.start({
		provider: 'google',
		// @ts-expect-error only `acrValues` and `maxAge`
		stepUp: { maxAge: 60, prompt: 'login' },
	});
}

export { stepUpMistakes };
