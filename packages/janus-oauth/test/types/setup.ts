/** The wiring every type test shares. */

import { createMemoryStores, janus, scryptHasher } from '@softistx/janus';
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
export const store = createMemoryOAuthStore();
export const issuer = 'https://id.example.test';
export const resources = {
	'https://api.example.test/mcp': { scopes: ['read'] },
};
export const keys = createMemorySigningKeys();
export const oauth = createOAuthServer({ auth, store, issuer, resources });
