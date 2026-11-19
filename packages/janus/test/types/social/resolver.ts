/**
 * Social sign-in with providers resolved at request time: a `social` block
 * that names no providers at all, and a resolver that answers something that
 * is not a provider. Cases S16 to S19, numbered on from `step-up.ts`.
 */

import { janus } from '../../../src/index';
import { Patient, store } from './fixtures';

function resolverMistakes() {
	// ── S16. A social block with neither providers nor a resolver ─────────
	void janus({
		user: Patient,
		store,
		// @ts-expect-error give `providers`, `resolveProvider`, or both
		social: {},
	});

	// ── S17. A resolver that answers a name, not a provider ───────────────
	void janus({
		user: Patient,
		store,
		social: {
			// @ts-expect-error the resolver answers a SocialProvider or null
			resolveProvider: async (name: string) => name,
		},
	});

	// ── S18. A resolver that is not async ─────────────────────────────────
	void janus({
		user: Patient,
		store,
		social: {
			// @ts-expect-error the resolver answers a Promise
			resolveProvider: (_name: string) => null,
		},
	});

	// ── S19. A resolver that answers undefined, not null ──────────────────
	void janus({
		user: Patient,
		store,
		social: {
			// @ts-expect-error the resolver answers a SocialProvider or null, never undefined
			resolveProvider: async (_name: string) => undefined,
		},
	});
}

export { resolverMistakes };
