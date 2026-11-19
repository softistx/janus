/** The wiring every type test shares. */

import {
	createMemoryApiKeys,
	createMemoryStores,
	janus,
	scryptHasher,
} from '@softistx/janus';
import { z } from 'zod';
import {
	createMemoryOAuthStore,
	createMemorySigningKeys,
	createOAuthServer,
} from '../../src/index';

export const auth = janus({
	user: z.strictObject({ email: z.email() }),
	password: { login: 'email' },
	store: createMemoryStores(),
	hasher: scryptHasher(),
});
/** An instance whose `apiKeys` has a `service` block: its keys may be a service key's. */
export const authWithService = janus({
	user: z.strictObject({ email: z.email() }),
	password: { login: 'email' },
	store: createMemoryStores(),
	hasher: scryptHasher(),
	apiKeys: {
		store: createMemoryApiKeys(),
		prefix: 'sk_',
		lifetimes: ['30d', 'never'],
		service: { authorize: () => true },
	},
});
export const store = createMemoryOAuthStore();
export const issuer = 'https://id.example.test';
export const resources = {
	'https://api.example.test/mcp': { scopes: ['read'] },
};
export const keys = createMemorySigningKeys();
export const oauth = createOAuthServer({ auth, store, issuer, resources });
