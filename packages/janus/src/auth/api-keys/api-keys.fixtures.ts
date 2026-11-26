/**
 * What the API keys' specs share: an instance wired with `apiKeys`, a user
 * signed in, and the session they hold. Specs only — no case lives here.
 */

import { ada, hasher, password, person } from '../../../test/auth';
import { fixedClock } from '../../time/clock';
import type { Duration } from '../../time/duration';
import type { UserEventListener } from '../events';
import { janus } from '../janus';
import { createMemoryApiKeys, createMemoryStores } from '../port/memory';
import type { ApiKeyStore, JanusStores } from '../port/types';

export const MINUTE = 60_000;
export const DAY = 86_400_000;

/** One user type, keys of 30 or 90 days, and a clock the spec drives. */
export function setup(
	options: {
		keys?: ApiKeyStore;
		events?: UserEventListener;
		store?: JanusStores;
		maxActive?: number;
		revokeOnPasswordReset?: boolean;
	} = {},
) {
	const clock = fixedClock(Date.UTC(2026, 8, 23));
	const keys = options.keys ?? createMemoryApiKeys();
	const auth = janus({
		user: person,
		password: { login: 'email' },
		store: options.store ?? createMemoryStores(),
		hasher,
		clock,
		...(options.events === undefined ? {} : { events: options.events }),
		apiKeys: {
			store: keys,
			prefix: 'sl_',
			lifetimes: ['30d', '90d'],
			...(options.maxActive === undefined
				? {}
				: { maxActive: options.maxActive }),
			...(options.revokeOnPasswordReset === undefined
				? {}
				: { revokeOnPasswordReset: options.revokeOnPasswordReset }),
		},
	});
	return { auth, keys, clock };
}

/** `setup` with service keys on: `'never'` among the lifetimes unless `never: false`. */
export function setupService(
	options: {
		keys?: ApiKeyStore;
		authorize?: (request: {
			user: { id: string; type: string };
			owner: { type: string; id: string };
			scopes: readonly string[];
		}) => boolean | Promise<boolean>;
		maxActive?: number;
		maxGrace?: Duration;
		never?: boolean;
	} = {},
) {
	const clock = fixedClock(Date.UTC(2026, 8, 23));
	const keys = options.keys ?? createMemoryApiKeys();
	const auth = janus({
		user: person,
		password: { login: 'email' },
		store: createMemoryStores(),
		hasher,
		clock,
		apiKeys: {
			store: keys,
			prefix: 'sl_',
			lifetimes:
				options.never === false
					? (['30d', '90d'] as const)
					: (['30d', '90d', 'never'] as const),
			service: {
				authorize: options.authorize ?? (() => true),
				...(options.maxActive === undefined
					? {}
					: { maxActive: options.maxActive }),
				...(options.maxGrace === undefined
					? {}
					: { maxGrace: options.maxGrace }),
			},
		},
	});
	return { auth, keys, clock };
}

/**
 * Ada, signed up, e-mail verified and signed in: the principal `create` takes.
 * `verified: false` leaves the address unproved.
 */
export async function signedIn(
	context: ReturnType<typeof setup>,
	options: { readonly verified?: boolean } = {},
) {
	const { auth } = context;
	const { user } = await auth.signUp({ ...ada, password });
	if (options.verified !== false) {
		const link = await auth.verifyEmail.send(user);
		await auth.verifyEmail.confirm(link.token);
	}
	const signed = await auth.signIn({ email: ada.email, password });
	const current = await auth.authenticate({
		authorization: `Bearer ${signed.token}`,
	});
	if (current === null) throw new Error('expected a session');
	return { user, current };
}

/** A signed-in user holding one key: its token and its request. */
export async function withKey(context: ReturnType<typeof setup>) {
	const { user, current } = await signedIn(context);
	const { apiKey, token } = await context.auth.apiKeys.create(current, {
		name: 'CI',
		lifetime: '30d',
	});
	return {
		user,
		apiKey,
		token,
		request: { authorization: `Bearer ${token}` },
	};
}
