/**
 * Editing and rotating a service key: a lifetime the block does not list, a
 * grace that is no duration, a field `updateOwned` does not edit, a
 * `service.maxGrace` that is no duration (cases 224–227), and the end of a
 * key: a lifetime with an exact expiry on creation or rotation, neither on
 * creation, an expiry that is no Date, and a system call (cases 232–240), of the two hundred and
 * fifty-seven — see `fixtures.ts`. The shapes that must keep compiling are at
 * the end.
 */

import { z } from 'zod';
import { createMemoryApiKeys, janus } from '../../../src/index';
import { hasher, request, store } from './fixtures';

const user = z.object({ email: z.email(), name: z.string() });

const withService = janus({
	user,
	password: { login: 'email' },
	store,
	hasher,
	apiKeys: {
		store: createMemoryApiKeys(),
		prefix: 'sl_',
		lifetimes: ['30d', 'never'],
		service: { authorize: () => true, maxGrace: '1d' },
	},
});

const boundTo = { type: 'workspace', id: 'w1' };

async function serviceKeyMistakes() {
	const current = await withService.authenticate(request);
	if (current === null) return;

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

	// ── 227. A longest grace that is no duration ──────────────────────────
	janus({
		user,
		password: { login: 'email' },
		store,
		hasher,
		apiKeys: {
			store: createMemoryApiKeys(),
			prefix: 'sl_',
			lifetimes: ['30d'],
			// @ts-expect-error `'a week'` is not a duration; `'7d'` is
			service: { authorize: () => true, maxGrace: 'a week' },
		},
	});

	// ── 232. A lifetime and an exact expiry together on creation ──────────
	// @ts-expect-error one or the other, never both
	await withService.apiKeys.createService(current, {
		name: 'k',
		owner: boundTo,
		scopes: ['mail:send'],
		lifetime: '30d',
		expiresAt: new Date(),
	});

	// ── 233. A lifetime and an exact expiry together on rotation ──────────
	// @ts-expect-error one or the other, never both
	await withService.apiKeys.rotateOwned(current, boundTo, 'id', {
		lifetime: '30d',
		expiresAt: new Date(),
	});

	// ── 234. A creation with neither: a key must end somehow ──────────────
	// @ts-expect-error give a lifetime or an expiresAt
	await withService.apiKeys.createService(current, {
		name: 'k',
		owner: boundTo,
		scopes: ['mail:send'],
	});

	// ── 235. An exact expiry that is a string, not a Date ─────────────────
	await withService.apiKeys.createService(current, {
		name: 'k',
		owner: boundTo,
		scopes: ['mail:send'],
		// @ts-expect-error `'2030-01-01'` is a string; `new Date('2030-01-01')` is a Date
		expiresAt: '2030-01-01',
	});

	// ── 236. A system call with no actor ──────────────────────────────────
	await withService.apiKeys.createServiceAsSystem(
		// @ts-expect-error a system principal names its `actor`
		{},
		{ name: 'k', owner: boundTo, scopes: ['mail:send'], lifetime: '30d' },
	);

	// ── 237. A member's principal passed in place of a system one ─────────
	await withService.apiKeys.createServiceAsSystem(
		// @ts-expect-error a session principal has no `actor`; pass { actor }
		current,
		{ name: 'k', owner: boundTo, scopes: ['mail:send'], lifetime: '30d' },
	);

	// ── 238. A system lifetime the configuration does not list ────────────
	await withService.apiKeys.createServiceAsSystem(
		{ actor: 'cli' },
		{
			name: 'k',
			owner: boundTo,
			scopes: ['mail:send'],
			// @ts-expect-error '7d' is not one of ['30d', 'never']
			lifetime: '7d',
		},
	);

	// ── 239. A system call on an instance with no `apiKeys.service` ───────
	const withoutService = janus({
		user,
		password: { login: 'email' },
		store,
		hasher,
		apiKeys: {
			store: createMemoryApiKeys(),
			prefix: 'sl_',
			lifetimes: ['30d'],
		},
	});
	// @ts-expect-error `createServiceAsSystem` exists only with `apiKeys.service`
	await withoutService.apiKeys.createServiceAsSystem(
		{ actor: 'cli' },
		{ name: 'k', owner: boundTo, scopes: ['mail:send'], lifetime: '30d' },
	);

	// ── 240. A member-shaped `authorizeSystem` ────────────────────────────
	janus({
		user,
		password: { login: 'email' },
		store,
		hasher,
		apiKeys: {
			store: createMemoryApiKeys(),
			prefix: 'sl_',
			lifetimes: ['30d'],
			service: {
				authorize: () => true,
				// @ts-expect-error a system request has an `actor`, not a `user`
				authorizeSystem: ({ user }) => user.id === 'x',
			},
		},
	});
}

/** What must keep compiling: no refusal lives below. */
async function allowedServiceKeys() {
	const principal = await withService.authenticate(request);
	if (principal === null) return;
	const service = await withService.apiKeys.createService(principal, {
		name: 'site',
		owner: boundTo,
		scopes: ['send'],
		lifetime: 'never',
	});
	// Editing and rotating: the fields are optional; a key ends by a lifetime, an exact expiry, or (on rotation) neither.
	const edited = await withService.apiKeys.updateOwned(
		principal,
		boundTo,
		service.apiKey.id,
		{ name: 'renamed', scopes: ['send'], details: { label: 'a' } },
	);
	const rotated = await withService.apiKeys.rotateOwned(
		principal,
		boundTo,
		service.apiKey.id,
		{ lifetime: '30d', grace: '1h', name: 'next' },
	);
	await withService.apiKeys.createService(principal, {
		name: 'dated',
		owner: boundTo,
		scopes: ['send'],
		expiresAt: new Date('2027-06-30T00:00:00Z'),
	});
	await withService.apiKeys.rotateOwned(principal, boundTo, 'id', {
		grace: '1h',
	});
	await withService.apiKeys.rotateOwned(principal, boundTo, 'id', {
		expiresAt: new Date('2027-06-30T00:00:00Z'),
	});
	await withService.apiKeys.createServiceAsSystem(
		{ actor: 'cli:provision' },
		{ name: 'system', owner: boundTo, scopes: ['send'], lifetime: '30d' },
	);
	const editedName: string = edited.name;
	const newToken: string = rotated.token;
	const previousId: string | null = rotated.previous.replacedBy;
	void editedName;
	void newToken;
	void previousId;
}

export { allowedServiceKeys, serviceKeyMistakes };
