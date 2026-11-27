/**
 * Editing and rotating a service key: a lifetime the block does not list, a
 * grace that is no duration, a field `updateOwned` does not edit and a
 * `service.maxGrace` that is no duration (cases 224–227) of the two hundred
 * and twenty-seven — see `fixtures.ts`. The shapes that must keep compiling
 * are at the end.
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
	// Editing and rotating: the fields are optional, the lifetime is required.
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
	const editedName: string = edited.name;
	const newToken: string = rotated.token;
	const previousId: string | null = rotated.previous.replacedBy;
	void editedName;
	void newToken;
	void previousId;
}

export { allowedServiceKeys, serviceKeyMistakes };

// An exact expiry is an alternative to the lifetime (the exclusion is a runtime refusal too).
async function exactExpiryShapes() {
	const current = await withService.authenticate(request);
	if (current === null) return;
	await withService.apiKeys.createService(current, {
		name: 'k',
		owner: boundTo,
		scopes: ['mail:send'],
		expiresAt: new Date(),
	});
	await withService.apiKeys.rotateOwned(current, boundTo, 'id', {});
}
void exactExpiryShapes;
