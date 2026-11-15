import { describe, expect, it, setDefaultTimeout } from 'bun:test';
import { janus } from '@softistx/janus';
import { defineJanusTables } from '@softistx/janus-drizzle';
import { openPglite } from '../../test/postgres';
import type { Adapters } from '../shared/config';
import { defineConfig } from './config';
import { connectKit } from './connect';
import { credentials, hasher, SPEC_TIMEOUT_MS, user } from './connect.fixtures';

setDefaultTimeout(SPEC_TIMEOUT_MS);

// `apiKeys: true` opts in to API keys over PostgreSQL: the table is checked
// and the store wired. Without it nothing API-key related is required.

const withKeys = (adapters: Adapters<true>) =>
	janus({
		user,
		password: { login: 'email' },
		hasher,
		...adapters,
		apiKeys: { store: adapters.apiKeyStore, prefix: 'sl_', lifetimes: ['30d'] },
	});

describe('connectKit() with apiKeys', () => {
	it('wires the API key store: a key is created and authenticates a request', async () => {
		const pg = await openPglite();
		try {
			await using kit = await connectKit(
				defineConfig({
					postgres: { db: pg.db },
					apiKeys: true,
					auth: withKeys,
				}),
			);
			const { user: ada, token: session } = await kit.auth.signUp(
				credentials(),
			);
			await kit.auth.verifyEmail.confirm(
				(await kit.auth.verifyEmail.send(ada)).token,
			);
			await kit.auth.verifyEmail.confirm(
				(await kit.auth.verifyEmail.send(ada)).token,
			);
			const signedIn = await kit.auth.authenticate(
				new Request('https://x.test', {
					headers: { authorization: `Bearer ${session}` },
				}),
			);
			if (signedIn === null) throw new Error('not signed in');
			const { apiKey, token } = await kit.auth.apiKeys.create(signedIn, {
				name: 'CI',
				lifetime: '30d',
			});
			const viaKey = await kit.auth.authenticate(
				new Request('https://x.test', {
					headers: { authorization: `Bearer ${token}` },
				}),
				{ apiKey: true },
			);
			expect(viaKey?.user.id).toBe(signedIn.user.id);
			expect((await kit.auth.apiKeys.list(signedIn.user)).items[0]?.id).toBe(
				apiKey.id,
			);
		} finally {
			await pg.close();
		}
	});

	it('fails at connect, naming api_keys, when the table is not migrated', async () => {
		const pg = await openPglite({ omit: 'apiKeys' });
		try {
			const outcome = await connectKit(
				defineConfig({
					postgres: { db: pg.db },
					apiKeys: true,
					auth: withKeys,
				}),
			).then(
				() => 'resolved',
				(error: Error) => error.message,
			);
			expect(outcome).toBe(
				'connectKit: Janus\'s tables are missing from this database: "api_keys". Apply the migration drizzle-kit generated from defineJanusTables(), to the database `postgres` names.',
			);
		} finally {
			await pg.close();
		}
	});

	it('refuses `apiKeys: true` beside tables that do not define the apiKeys table', () => {
		const { apiKeys: _, ...without } = defineJanusTables();
		expect(() =>
			defineConfig({
				postgres: { url: 'postgres://x.test/db', tables: without },
				apiKeys: true,
				auth: withKeys,
			}),
		).toThrow(
			'defineConfig: `apiKeys: true` needs the `apiKeys` table in `postgres.tables`',
		);
	});

	it('requires and wires nothing without it, whether the table is migrated or not', async () => {
		const pg = await openPglite({ omit: 'apiKeys' });
		try {
			let seen: object | undefined;
			await using kit = await connectKit(
				defineConfig({
					postgres: { db: pg.db },
					auth: (adapters) => {
						seen = adapters;
						return janus({
							user,
							password: { login: 'email' },
							hasher,
							...adapters,
						});
					},
				}),
			);
			expect(seen).not.toHaveProperty('apiKeyStore');
			expect((await kit.ping()).ok).toBe(true);
		} finally {
			await pg.close();
		}
	});

	it('refuses an `apiKeys` that is not a boolean', () => {
		expect(() =>
			defineConfig({
				postgres: { url: 'postgres://x.test/db' },
				// @ts-expect-error a string, as plain JavaScript could pass
				apiKeys: 'yes',
				auth: (adapters) =>
					janus({ user, password: { login: 'email' }, hasher, ...adapters }),
			}),
		).toThrow('defineConfig: `apiKeys` is true or false.');
	});
});
