/** The `janus()` instance the specs run on: a TOTP, an API-key store, a fixed clock. */

import {
	createMemoryApiKeys,
	createMemoryStores,
	fixedClock,
	janus,
	scryptHasher,
} from '@softistx/janus';
import { z } from 'zod';

export const password = 'correct horse';
export const email = 'ada@example.test';

export function instance(options: { device?: boolean } = {}) {
	const clock = fixedClock(Date.UTC(2026, 10, 6));
	const auth = janus({
		user: z.strictObject({ email: z.email(), name: z.string() }),
		password: { login: 'email' },
		store: createMemoryStores(),
		hasher: scryptHasher({ cost: 10 }),
		clock,
		apiKeys: {
			store: createMemoryApiKeys(),
			prefix: 'sl_',
			lifetimes: ['30d'],
			maxActive: 1,
		},
		...(options.device === true
			? {
					devices: {
						keys: [{ id: 'd1', key: Buffer.alloc(32, 2).toString('base64') }],
					},
				}
			: {}),
		secondFactor: {
			issuer: 'Clinic',
			keys: [{ id: 'k1', key: Buffer.alloc(32, 1).toString('base64') }],
		},
	});
	return { auth, clock };
}

export type Instance = ReturnType<typeof instance>;
