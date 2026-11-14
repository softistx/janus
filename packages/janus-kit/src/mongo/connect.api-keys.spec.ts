import { describe, expect, it } from 'bun:test';
import { janus, scryptHasher } from '@softistx/janus';
import { syncMongoAdapter, syncMongoApiKeys } from '@softistx/janus-mongo';
import type { Db } from 'mongodb';
import { z } from 'zod';
import { defineConfig } from './config';
import { connectKit } from './connect';
import { mongoPerFile } from './connect.fixtures';

// `apiKeys: true` opts in to API keys over MongoDB: the collection and its
// indexes are checked and the store wired. Without it nothing is required.

const { database } = mongoPerFile();
const user = z.object({ email: z.email() });
const hasher = scryptHasher({ cost: 10 });

function withApiKeys(db: Db) {
	return defineConfig({
		mongo: { db },
		apiKeys: true,
		auth: (adapters) =>
			janus({
				user,
				password: { login: 'email' },
				hasher,
				...adapters,
				apiKeys: {
					store: adapters.apiKeyStore,
					prefix: 'sl_',
					lifetimes: ['30d'],
				},
			}),
	});
}

describe('connectKit() over MongoDB with apiKeys', () => {
	it('wires the API key store: a key is created and authenticates a request', async () => {
		const db = await database();
		await syncMongoApiKeys(db);
		await using kit = await connectKit(
			defineConfig({
				mongo: { db },
				apiKeys: true,
				auth: (adapters) =>
					janus({
						user,
						password: { login: 'email' },
						hasher,
						...adapters,
						apiKeys: {
							store: adapters.apiKeyStore,
							prefix: 'sl_',
							lifetimes: ['30d'],
						},
					}),
			}),
		);
		const { user: ada, token: session } = await kit.auth.signUp({
			email: 'ada@example.test',
			password: 'correct horse',
		});
		await kit.auth.verifyEmail.confirm(
			(await kit.auth.verifyEmail.send(ada)).token,
		);
		const signedIn = await kit.auth.authenticate(
			new Request('https://x.test', {
				headers: { authorization: `Bearer ${session}` },
			}),
		);
		if (signedIn === null) throw new Error('not signed in');
		const { token } = await kit.auth.apiKeys.create(signedIn, {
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
	});

	it('fails at connect, naming apiKeys, when its collection is not synced, and writes nothing', async () => {
		const db = await database();
		const outcome = await connectKit(
			defineConfig({
				mongo: { db },
				apiKeys: true,
				auth: (adapters) =>
					janus({
						user,
						password: { login: 'email' },
						hasher,
						...adapters,
						apiKeys: {
							store: adapters.apiKeyStore,
							prefix: 'sl_',
							lifetimes: ['30d'],
						},
					}),
			}),
		).then(
			() => 'resolved',
			(error: Error) => error.message,
		);
		expect(outcome).toBe(
			"connectKit: Janus's collections are not in sync with @softistx/janus-mongo: apiKeys (missing). Run syncMongoApiKeys(db), a deployment step, against the database `mongo` names.",
		);
		expect(
			(await db.listCollections().toArray()).map(({ name }) => name),
		).not.toContain('apiKeys');
	});

	it('names both sync calls when apiKeys and another collection are missing', async () => {
		const db = await database();
		await db.collection('users').dropIndex('loginUnique');
		const outcome = await connectKit(withApiKeys(db)).then(
			() => 'resolved',
			(error: Error) => error.message,
		);
		expect(outcome).toBe(
			"connectKit: Janus's collections are not in sync with @softistx/janus-mongo: users (indexes), apiKeys (missing). Run syncMongoAdapter(db) and syncMongoApiKeys(db), a deployment step, against the database `mongo` names.",
		);
	});

	it('warns naming syncMongoApiKeys(db) when only the apiKeys collection drifted', async () => {
		const db = await database();
		await syncMongoAdapter(db);
		await syncMongoApiKeys(db);
		await db.command({ collMod: 'apiKeys', validator: {} });
		const warnings: { message: string; code: string | undefined }[] = [];
		const onWarning = (warning: Error & { code?: string }) => {
			warnings.push({ message: warning.message, code: warning.code });
		};
		process.on('warning', onWarning);
		try {
			await using kit = await connectKit(withApiKeys(db));
			expect((await kit.ping()).ok).toBe(true);
			await new Promise((resolve) => setImmediate(resolve));
			expect(warnings).toEqual([
				{
					message:
						"connectKit: Janus's collections differ from this @softistx/janus-mongo's definitions: apiKeys (validator). Run syncMongoApiKeys(db) once every instance runs this version.",
					code: 'JANUS_KIT_COLLECTIONS_DRIFTED',
				},
			]);
		} finally {
			process.off('warning', onWarning);
		}
	});

	it('requires and wires nothing without it', async () => {
		const db = await database();
		let seen: object | undefined;
		await using kit = await connectKit(
			defineConfig({
				mongo: { db },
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
		expect(
			(await db.listCollections().toArray()).map(({ name }) => name),
		).not.toContain('apiKeys');
	});
});
