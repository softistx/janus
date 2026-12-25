import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import {
	createMemoryStores,
	fixedClock,
	janus,
	scryptHasher,
} from '@softistx/janus';
import { createOAuthServer, type OAuthStore } from '@softistx/janus-oauth';
import { z } from 'zod';
import { startMongo, type TestServer } from '../test/server';
import { createMongoOAuth, syncMongoOAuth } from './index';

/**
 * The server over MongoDB: a consent whose standing grant changed before its
 * write, and what a later undo must not give back.
 */
const RESOURCE = 'https://api.example.test';
const REDIRECT = 'https://app.example.test/cb';
const VERIFIER = 'v'.repeat(64);
const CHALLENGE = new Bun.CryptoHasher('sha256')
	.update(VERIFIER)
	.digest('base64url');

let server: TestServer;

beforeAll(async () => {
	server = await startMongo();
}, 120_000);

afterAll(async () => {
	await server.stop();
}, 30_000);

async function setup(name: string) {
	const db = server.client.db(name);
	await syncMongoOAuth(db);
	const store = createMongoOAuth(db);
	// Far ahead, so no TTL index removes a record under a spec.
	const clock = fixedClock(Date.UTC(2126, 0, 1));
	const auth = janus({
		user: z.strictObject({ email: z.email() }),
		password: { login: 'email' },
		store: createMemoryStores(),
		hasher: scryptHasher({ cost: 10 }),
		clock,
	});
	const oauth = createOAuthServer({
		auth,
		store,
		issuer: 'https://id.example.test',
		resources: {
			[RESOURCE]: {
				scopes: ['read', 'write'],
				authorizationDetails: {
					payment: { schema: z.looseObject({ type: z.literal('payment') }) },
				},
			},
		},
		deviceAuthorization: { verificationUri: 'https://id.example.test/device' },
		clock,
	});
	await store.upsertClient({
		id: 'client-1',
		name: 'Example client',
		redirectUris: [REDIRECT],
		source: 'registered',
		createdAt: clock.now(),
		expiresAt: null,
		grantTypes: [
			'authorization_code',
			'urn:ietf:params:oauth:grant-type:device_code',
		],
		authorizationDetailsTypes: ['payment'],
	});
	const user = await auth.create({ email: 'ada@example.test' });
	const tick = () => clock.advance(6_000);

	async function consent(scope: string, extra: Record<string, string> = {}) {
		const { requestId } = await oauth.authorize({
			response_type: 'code',
			client_id: 'client-1',
			redirect_uri: REDIRECT,
			resource: RESOURCE,
			scope,
			state: 'xyz',
			code_challenge: CHALLENGE,
			code_challenge_method: 'S256',
			...extra,
		});
		const answer = await oauth.approve(user, requestId, {});
		const code = new URL(answer.redirectTo).searchParams.get('code') ?? '';
		return { ...answer, code };
	}

	const exchange = (code: string) =>
		oauth.exchangeCode({
			grant_type: 'authorization_code',
			code,
			redirect_uri: REDIRECT,
			client_id: 'client-1',
			resource: RESOURCE,
			code_verifier: VERIFIER,
		});

	async function device(scope: string) {
		const started = await oauth.authorizeDevice({
			client_id: 'client-1',
			resource: RESOURCE,
			scope,
		});
		const approve = () => oauth.approveDevice(user, started.user_code, {});
		const poll = () => {
			tick();
			return oauth.exchangeDeviceCode({
				grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
				device_code: started.device_code,
				client_id: 'client-1',
			});
		};
		return { approve, poll };
	}

	const active = async (token: string) =>
		(await oauth.introspect({ token })).active;

	return { store, oauth, user, tick, consent, exchange, device, active };
}

/** Runs `hook` once, just before the next grant write, whichever store method makes it. */
function beforeWrite(store: OAuthStore, hook: () => unknown): void {
	const upsert = store.upsertGrant;
	const restore = store.restoreGrant;
	if (restore === undefined) throw new Error('the store has no restoreGrant');
	const unpatch = () =>
		Object.assign(store, { upsertGrant: upsert, restoreGrant: restore });
	const patched: Partial<OAuthStore> = {
		upsertGrant: async (record) => {
			unpatch();
			await hook();
			return upsert(record);
		},
		restoreGrant: async (left, previous, at) => {
			unpatch();
			await hook();
			return restore(left, previous, at);
		},
	};
	Object.assign(store, patched);
}

const detailed = {
	authorization_details: JSON.stringify([{ type: 'payment', amount: 10 }]),
};

describe('a consent whose standing grant changed before its write', () => {
	it('never gives back the scopes an undo took meanwhile', async () => {
		const env = await setup('serverStaleScopes');
		await env.consent('read');
		env.tick();
		const wider = await env.consent('read write');
		env.tick();
		beforeWrite(env.store, () =>
			env.oauth.grants.undoApproval(env.user, wider.receipt),
		);
		const late = await env.consent('read write');

		expect(await env.oauth.grants.undoApproval(env.user, late.receipt)).toBe(
			'restored',
		);
		expect((await env.store.findGrant(late.grantId))?.scopes).toEqual(['read']);
	}, 60_000);

	it('never writes back a detail an undo took meanwhile', async () => {
		const env = await setup('serverStaleDetails');
		await env.consent('read');
		env.tick();
		const added = await env.consent('read', detailed);
		env.tick();
		beforeWrite(env.store, () =>
			env.oauth.grants.undoApproval(env.user, added.receipt),
		);
		const late = await env.consent('read');

		const grant = await env.store.findGrant(late.grantId);
		expect(grant?.authorizationDetails ?? []).toEqual([]);
	}, 60_000);

	it('refuses a device approval, and revokes what its device already got', async () => {
		const env = await setup('serverStaleDevice');
		await (await env.device('read')).approve();
		env.tick();
		const wider = await (await env.device('read write')).approve();
		env.tick();
		const late = await env.device('read write');
		let served = '';
		beforeWrite(env.store, async () => {
			served = (await late.poll()).access_token;
			await env.oauth.grants.undoApproval(env.user, wider.receipt);
		});

		expect(await late.approve().catch((error: unknown) => error)).toMatchObject(
			{ code: 'invalid_request' },
		);
		expect(served).not.toBe('');
		expect(await env.active(served)).toBe(false);
		expect(
			(await env.store.findGrant(wider.grantId))?.revokedAt,
		).not.toBeNull();
	}, 60_000);
});

describe('an undo whose code was spent', () => {
	it('keeps no token of a consent raced by the one that read before it', async () => {
		const env = await setup('serverSpentRace');
		await env.consent('read');
		env.tick();
		let early: Awaited<ReturnType<typeof env.consent>> | undefined;
		let tokens = '';
		beforeWrite(env.store, async () => {
			early = await env.consent('read write');
			tokens = (await env.exchange(early.code)).access_token;
			env.tick();
		});
		const late = await env.consent('read write');

		expect(await env.oauth.grants.undoApproval(env.user, late.receipt)).toBe(
			'restored',
		);
		if (early === undefined) throw new Error('the hook did not run');
		expect(await env.oauth.grants.undoApproval(env.user, early.receipt)).toBe(
			'revoked',
		);
		expect(await env.active(tokens)).toBe(false);
	}, 60_000);

	it('revokes a grant found back at the previous state', async () => {
		const env = await setup('serverSpentRewound');
		await env.consent('read');
		env.tick();
		const wider = await env.consent('read write');
		const tokens = await env.exchange(wider.code);
		const grant = await env.store.findGrant(wider.grantId);
		const previous = wider.receipt.previous;
		if (grant === null || previous === null) throw new Error('no state');
		await env.store.upsertGrant({
			...grant,
			scopes: [...previous.scopes],
			updatedAt: new Date(previous.updatedAt),
		});

		expect(await env.oauth.grants.undoApproval(env.user, wider.receipt)).toBe(
			'revoked',
		);
		expect(await env.active(tokens.access_token)).toBe(false);
	}, 60_000);
});
