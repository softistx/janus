/**
 * API keys: no `auth.apiKeys` without the block, a lifetime the block does not
 * list, and a hand-built `Authenticated` with no `via`. Cases 115–118 of the
 * one hundred and seventy-nine — see `fixtures.ts`. The shapes that must keep
 * compiling are at the end.
 */

import { z } from 'zod';
import {
	type Authenticated,
	createMemoryApiKeys,
	janus,
	type Principal,
} from '../../../src/index';
import { hasher, one, request, store } from './fixtures';

const withKeys = janus({
	user: z.object({ email: z.email(), name: z.string() }),
	password: { login: 'email' },
	store,
	hasher,
	apiKeys: {
		store: createMemoryApiKeys(),
		prefix: 'sl_',
		lifetimes: ['30d', '90d'],
	},
});

async function apiKeyMistakes() {
	// ── 115. Keys on an instance without the block ────────────────────────
	// @ts-expect-error no `apiKeys` block, no `auth.apiKeys`
	void one.apiKeys;

	const current = await withKeys.authenticate(request);
	if (current === null) return;

	// ── 116. A lifetime the block does not list ───────────────────────────
	// @ts-expect-error '7d' is not one of ['30d', '90d']
	await withKeys.apiKeys.create(current, { name: 'ci', lifetime: '7d' });

	// ── 117. A hand-built session principal with no `via` ─────────────────
	// @ts-expect-error `via: 'session'` is required to tell it from a key's
	const double: Authenticated<typeof current.user> = {
		user: current.user,
		session: current.session,
		token: 't',
		renewed: false,
	};
	void double;

	// ── 118. The default overload never yields a key principal ────────────
	// @ts-expect-error `via` is only 'session' without `apiKey: true`
	void (current.via === 'apiKey');
}

/** What must keep compiling: no refusal lives below. */
async function allowedApiKeys() {
	const current = await withKeys.authenticate(request);
	if (current === null) return;
	const principal = current as Principal<typeof current.user>;
	const created = await withKeys.apiKeys.create(principal, {
		name: 'ci',
		lifetime: '90d',
	});
	const token: string = created.token;
	const hint: string = created.apiKey.hint;
	if (principal.via === 'apiKey') {
		const noSession: null = principal.session;
		void noSession;
	}
	void token;
	void hint;

	// `apiKey: true` answers a Principal, narrowed on `via`.
	const asked = await withKeys.authenticate(request, { apiKey: true });
	if (asked?.via === 'apiKey') {
		const id: string = asked.apiKey.id;
		const noSession: null = asked.session;
		void id;
		void noSession;
	} else if (asked !== null) {
		const session: Date = asked.session.expiresAt;
		void session;
	}
}

export { allowedApiKeys, apiKeyMistakes };
