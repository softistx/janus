/**
 * API keys: no `auth.apiKeys` without the block, a lifetime the block does not
 * list, and a hand-built `Authenticated` with no `via` (cases 115–118), and
 * the scopes, bound object and expiry notices (cases 186–193, 207–211 and 224–226) of the
 * two hundred and twenty-six — see `fixtures.ts`. The shapes that must keep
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

const withService = janus({
	user: z.object({ email: z.email(), name: z.string() }),
	password: { login: 'email' },
	store,
	hasher,
	apiKeys: {
		store: createMemoryApiKeys(),
		prefix: 'sl_',
		lifetimes: ['30d', 'never'],
		service: { authorize: () => true },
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

	// ── 186. A bound object given as its id alone ─────────────────────────
	void withKeys.apiKeys.create(current, {
		name: 'a',
		lifetime: '30d',
		// @ts-expect-error `bound` is `{ type, id }`
		bound: 'w1',
	});

	// ── 187. Scopes given as one space-separated string ───────────────────
	void withKeys.apiKeys.create(current, {
		name: 'a',
		lifetime: '30d',
		// @ts-expect-error `scopes` is a list
		scopes: 'a b',
	});

	// ── 188. listBound without the object's type ──────────────────────────
	// @ts-expect-error `type` is missing
	void withKeys.apiKeys.listBound({ id: 'w1' });

	// ── 189. A notice window that is no duration ──────────────────────────
	// @ts-expect-error `'7 days'` is not a duration; `'7d'` is
	void withKeys.apiKeys.expiring({ within: '7 days' });

	// ── 190. A key's bound object read without its null ───────────────────
	const asked = await withKeys.authenticate(request, { apiKey: true });
	if (asked?.via === 'apiKey') {
		// @ts-expect-error `bound` is null on a key bound to none
		void asked.bound.id;
	}

	// ── 191. `get` given the user where `{ owner }` belongs ───────────────
	const owner = asked?.via === 'apiKey' ? asked.user : current.user;
	// @ts-expect-error the second argument is `{ owner }`, not the user
	void withKeys.apiKeys.get('id', owner);

	// ── 192. A bound filter given as its id alone ─────────────────────────
	// @ts-expect-error `bound` is `{ type, id }`, or `null` for none
	void withKeys.apiKeys.list(owner, { bound: 'w1' });

	// ── 193. A bound filter with no id ────────────────────────────────────
	// @ts-expect-error `id` is missing
	void withKeys.apiKeys.list(owner, { bound: { type: 'w' } });

	// ── 207. Service keys on an instance without `apiKeys.service` ────────
	// @ts-expect-error no `service` block, no `createService`
	void withKeys.apiKeys.createService;

	// ── 208. `'never'` is no lifetime of a user's key ─────────────────────
	// @ts-expect-error only `createService` takes 'never'
	await withService.apiKeys.create(current, { name: 'ci', lifetime: 'never' });

	// ── 209. A service key with no owner or no scopes ─────────────────────
	// @ts-expect-error `owner` and `scopes` are required
	await withService.apiKeys.createService(current, {
		name: 'site',
		lifetime: 'never',
	});

	// ── 210. A service key's user read as a user ──────────────────────────
	const served = await withService.authenticate(request, {
		apiKey: true,
		service: true,
	});
	if (served?.via === 'serviceKey') {
		// @ts-expect-error a service key has no user: `user` is null
		void served.user.id;
	}

	const boundTo = { type: 'workspace', id: 'w1' };
	// ── 224. A rotation lifetime the configuration does not list ──────────
	await withService.apiKeys.rotateOwned(current, boundTo, 'id', {
		// @ts-expect-error '7d' is not one of ['30d', 'never']
		lifetime: '7d',
	});

	// ── 225. A grace that is no duration ──────────────────────────────────
	await withService.apiKeys.rotateOwned(current, boundTo, 'id', {
		lifetime: '30d',
		// @ts-expect-error `'1 hour'` is not a duration; `'1h'` is
		grace: '1 hour',
	});

	// ── 226. A field `updateOwned` does not edit ──────────────────────────
	await withService.apiKeys.updateOwned(current, boundTo, 'id', {
		name: 'renamed',
		// @ts-expect-error a key's lifetime is changed by rotating it
		lifetime: '30d',
	});

	// ── 211. `'never'` lifetime without `apiKeys.service` ─────────────────
	janus({
		user: z.object({ email: z.email(), name: z.string() }),
		password: { login: 'email' },
		store,
		hasher,
		apiKeys: {
			store: createMemoryApiKeys(),
			prefix: 'sl_',
			// @ts-expect-error 'never' needs apiKeys.service
			lifetimes: ['30d', 'never'],
		},
	});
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

	// Scopes and a bound object at creation, read back on the key principal.
	const scoped = await withKeys.apiKeys.create(principal, {
		name: 'assistant',
		lifetime: '30d',
		scopes: ['tools:read'],
		bound: { type: 'workspace', id: 'w1' },
	});
	const scopes: readonly string[] | null = scoped.apiKey.scopes;
	void scopes;
	if (asked?.via === 'apiKey') {
		const granted: readonly string[] | null = asked.scopes;
		const workspace: string | undefined = asked.bound?.id;
		void granted;
		void workspace;
	}
	// `get` answers a key or null; `list` filters on a bound object or on none.
	const found = await withKeys.apiKeys.get('id', { owner: principal.user });
	const hintOrNull: string | null = found?.hint ?? null;
	const unbound = await withKeys.apiKeys.list(principal.user, { bound: null });
	const inWorkspace = await withKeys.apiKeys.list(principal.user, {
		limit: 5,
		bound: { type: 'workspace', id: 'w1' },
	});
	void hintOrNull;
	void unbound;
	void inWorkspace;
	const page = await withKeys.apiKeys.listBound({
		type: 'workspace',
		id: 'w1',
	});
	const revoked: number = await withKeys.apiKeys.revokeAllBound(
		principal.user,
		{
			type: 'workspace',
			id: 'w1',
		},
	);
	const due = await withKeys.apiKeys.expiring({ within: '7d', limit: 50 });
	const claimed: boolean = await withKeys.apiKeys.markExpiryNotified(
		due.items[0]?.id ?? '',
	);
	void page;
	void revoked;
	void claimed;

	// Service keys: `createService` takes 'never', the principal has no user.
	const service = await withService.apiKeys.createService(principal, {
		name: 'site',
		owner: { type: 'workspace', id: 'w1' },
		scopes: ['send'],
		lifetime: 'never',
	});
	const ownerId: string = service.apiKey.bound?.id ?? '';
	void ownerId;
	// Editing and rotating: the fields are optional, the lifetime is required.
	const edited = await withService.apiKeys.updateOwned(
		principal,
		{ type: 'workspace', id: 'w1' },
		service.apiKey.id,
		{ name: 'renamed', scopes: ['send'], details: { label: 'a' } },
	);
	const rotated = await withService.apiKeys.rotateOwned(
		principal,
		{ type: 'workspace', id: 'w1' },
		service.apiKey.id,
		{ lifetime: '30d', grace: '1h', name: 'next' },
	);
	const editedName: string = edited.name;
	const newToken: string = rotated.token;
	const previousId: string | null = rotated.previous.replacedBy;
	void editedName;
	void newToken;
	void previousId;
	const served = await withService.authenticate(request, {
		apiKey: true,
		service: true,
	});
	if (served?.via === 'serviceKey') {
		const user: null = served.user;
		const scopes: readonly string[] = served.scopes;
		void user;
		void scopes;
	}
}

export { allowedApiKeys, apiKeyMistakes };
