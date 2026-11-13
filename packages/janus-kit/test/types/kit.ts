/**
 * What the kit refuses at compile time: each `@ts-expect-error` is a
 * plausible mistake that must not compile. What must keep compiling is above
 * them.
 */

import type { PgDatabase } from '@softistx/drizzle/pg';
import { janus, scryptHasher } from '@softistx/janus';
import { defineModel, permissions } from '@softistx/janus/permissions';
import type { RedisConnection } from '@softistx/redis';
import { z } from 'zod';
import {
	connectKit,
	defineConfig,
	type KitApiKeyStore,
} from '../../src/drizzle/index';

declare const db: PgDatabase;
declare const connection: RedisConnection;

const auth = (
	adapters: Parameters<Parameters<typeof defineConfig>[0]['auth']>[0],
) =>
	janus({
		users: {
			patient: {
				schema: z.object({ email: z.email() }),
				password: { login: 'email' },
			},
			staff: {
				schema: z.object({ username: z.string() }),
				password: { login: 'username' },
			},
		},
		hasher: scryptHasher(),
		...adapters,
	});

// Must keep compiling: auth's types reach access, and both reach the kit.
export const kit = await connectKit(
	defineConfig({
		postgres: { url: 'postgres://localhost/janus' },
		redis: { connection, prefix: 'clinic:' },
		auth,
		access: ({ relations, auth }) =>
			permissions({
				model: defineModel({
					subjects: auth.types,
					types: {
						record: {
							related: { doctors: ['staff'], patients: ['patient'] },
							permits: { view: ['doctors', 'patients'] },
						},
					},
				}),
				store: relations,
			}),
	}),
);
export const signIn = kit.auth.staff.signIn({ username: 'ada', password: 'x' });
export const allowed = kit.access.can({ type: 'staff', id: 's1' }, 'view', {
	type: 'record',
	id: 'r1',
});

const authOnly = await connectKit(defineConfig({ postgres: { db }, auth }));

// @ts-expect-error 1. access on a kit configured without it
authOnly.access;
// @ts-expect-error 2. a user type the auth does not have
kit.auth.nurse;
// @ts-expect-error 3. a permission the model does not have
kit.access.can({ type: 'staff', id: 's1' }, 'edit', {
	type: 'record',
	id: 'r1',
});
// @ts-expect-error 4. both a URL and a Drizzle instance
defineConfig({ postgres: { url: 'postgres://localhost/janus', db }, auth });
defineConfig({
	postgres: { db },
	// @ts-expect-error 5. both a Redis URL and a connection
	redis: { url: 'redis://localhost', connection },
	auth,
});
defineConfig({
	postgres: { db },
	// @ts-expect-error 6. client options beside a connection that is already open
	redis: { connection, clientOptions: { tls: true } },
	auth,
});
// @ts-expect-error 7. the schema of the tables, not the tables built in it
defineConfig({ postgres: { db, schema: 'janus' }, auth });
// @ts-expect-error 8. no auth: the kit wires janus(), it does not replace it
defineConfig({ postgres: { db } });
// @ts-expect-error 9. neither a URL nor a Drizzle instance
defineConfig({ postgres: {}, auth });
// @ts-expect-error 10. telemetry as a string, as an environment variable reads
defineConfig({ postgres: { db }, telemetry: 'true', auth });

// Must keep compiling: with `apiKeys: true`, `auth` is given the store, and
// an explicit `defineConfig<A, P>` still compiles.
defineConfig({
	postgres: { db },
	apiKeys: true,
	auth: (adapters) => {
		const store: KitApiKeyStore = adapters.apiKeyStore;
		void store;
		return auth(adapters);
	},
});
defineConfig<ReturnType<typeof auth>, never>({ postgres: { db }, auth });
defineConfig({
	postgres: { db },
	auth: (adapters) => {
		// @ts-expect-error 11. no `apiKeys: true`, no `apiKeyStore`
		void adapters.apiKeyStore;
		return auth(adapters);
	},
});
declare const flag: boolean;
defineConfig({
	postgres: { db },
	apiKeys: flag,
	auth: (adapters) => {
		// @ts-expect-error 12. `apiKeys` only known to be a boolean: not opted in
		void adapters.apiKeyStore;
		return auth(adapters);
	},
});
