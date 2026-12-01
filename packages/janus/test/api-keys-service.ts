/** Specs only: an instance wired with `apiKeys` and `service`, and a user signed in on it. Shared by the service-key specs. */

import { janus } from '../src/auth/janus';
import {
	createMemoryApiKeys,
	createMemoryStores,
} from '../src/auth/port/memory';
import type { ApiKeyStore } from '../src/auth/port/types';
import { fixedClock } from '../src/time/clock';
import type { Duration } from '../src/time/duration';
import { ada, hasher, password, person } from './auth';

export const MINUTE = 60_000;

/** `setup` with service keys on: `'never'` among the lifetimes unless `never: false`. */
export function setupService(
	options: {
		keys?: ApiKeyStore;
		authorize?: (request: {
			user: { id: string; type: string };
			owner: { type: string; id: string };
			scopes: readonly string[];
		}) => boolean | Promise<boolean>;
		authorizeSystem?: (request: {
			actor: string;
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
				...(options.authorizeSystem === undefined
					? {}
					: { authorizeSystem: options.authorizeSystem }),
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

/** Ada, signed up, e-mail verified and signed in on `setupService`'s instance. */
export async function signedInService(
	context: ReturnType<typeof setupService>,
) {
	const { auth } = context;
	const { user } = await auth.signUp({ ...ada, password });
	const link = await auth.verifyEmail.send(user);
	await auth.verifyEmail.confirm(link.token);
	const signed = await auth.signIn({ email: ada.email, password });
	const current = await auth.authenticate({
		authorization: `Bearer ${signed.token}`,
	});
	if (current === null) throw new Error('expected a session');
	return { user, current };
}
