/**
 * `social.unverifiedHolder`: a word that is neither `'refuse'` nor
 * `'replace'`, and a function that answers something else. Cases S22 and
 * S23, numbered on from `step-up.ts`; the shapes that compile follow them.
 */

import { janus } from '../../../src/index';
import { idp, Patient, store } from './fixtures';

function unverifiedHolderMistakes() {
	// ── S22. A word the policy does not know ──────────────────────────────
	void janus({
		user: Patient,
		store,
		social: {
			providers: { google: idp },
			// @ts-expect-error 'takeover' is not 'refuse' | 'replace'
			unverifiedHolder: 'takeover',
		},
	});

	// ── S23. A function that answers a boolean ────────────────────────────
	void janus({
		user: Patient,
		store,
		social: {
			providers: { google: idp },
			// @ts-expect-error the function answers 'refuse' or 'replace'
			unverifiedHolder: () => true,
		},
	});
}

/** What must keep compiling: the word, a function, an async function. */
function unverifiedHolderAllowed() {
	void janus({
		user: Patient,
		store,
		social: { providers: { google: idp }, unverifiedHolder: 'replace' },
	});
	void janus({
		user: Patient,
		store,
		social: {
			providers: { google: idp },
			unverifiedHolder: (holder, profile) =>
				holder.type === 'user' && profile.provider === 'google'
					? 'replace'
					: 'refuse',
		},
	});
	void janus({
		user: Patient,
		store,
		social: {
			providers: { google: idp },
			unverifiedHolder: async () => 'refuse' as const,
		},
	});
}

export { unverifiedHolderAllowed, unverifiedHolderMistakes };
