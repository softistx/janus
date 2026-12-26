import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import type { DocumentOf } from '@softistx/mongo';
import { startMongo, type TestServer } from '../test/server';
import { detailed, setup } from '../test/undo-server';
import type { oauthGrants } from './grants-collection';

/**
 * A grant whose stored authorization details cannot be read: ending its access
 * still works, and nothing is used or widened from it.
 */
let server: TestServer;

beforeAll(async () => {
	server = await startMongo();
}, 120_000);

afterAll(async () => {
	await server.stop();
}, 30_000);

type Env = Awaited<ReturnType<typeof setup>>;

const DAMAGED = 'damaged-value';
const BOUND = { type: 'workspace', id: 'w-1' };

const stored = (env: Env, grantId: string) =>
	env.db
		.collection<DocumentOf<typeof oauthGrants>>('oauthGrants')
		.findOne({ _id: grantId }) as Promise<Record<string, unknown> | null>;

const damage = (env: Env, grantId: string) =>
	env.db
		.collection<DocumentOf<typeof oauthGrants>>('oauthGrants')
		.updateOne({ _id: grantId }, { $set: { authorizationDetails: DAMAGED } });

/** The tokens of a grant that still stand, access and refresh. */
async function open(env: Env, grantId: string): Promise<number> {
	const filter = { grantId, revokedAt: null };
	const [access, refresh] = await Promise.all(
		['oauthAccessTokens', 'oauthRefreshTokens'].map((name) =>
			env.db.collection(name).countDocuments(filter),
		),
	);
	return (access ?? 0) + (refresh ?? 0);
}

/** The shared client, allowed to refresh, so an exchange answers both tokens. */
async function allowRefresh(env: Env) {
	const client = await env.store.findClient('client-1');
	if (client === null) throw new Error('the spec client is missing');
	await env.store.upsertClient({
		...client,
		grantTypes: [...(client.grantTypes ?? []), 'refresh_token'],
	});
}

/** A detailed consent with its tokens, then the stored details damaged. */
async function damaged(name: string, options = {}) {
	const env = await setup(server, name);
	await allowRefresh(env);
	const consent = await env.consent('read', detailed, options);
	const tokens = await env.exchange(consent.code);
	await damage(env, consent.grantId);
	expect(await open(env, consent.grantId)).toBe(2);
	return { env, consent, tokens, grantId: consent.grantId };
}

const revocations = (env: Env) =>
	env.events
		.filter((event) => event.type === 'oauth.grant.revoked')
		.map(({ data }) => data);

/** That the grant is revoked, with its tokens. */
async function expectClosed(env: Env, grantId: string) {
	expect((await stored(env, grantId))?.['revokedAt']).not.toBeNull();
	expect(await open(env, grantId)).toBe(0);
}

describe('ending the access of a grant whose details cannot be read', () => {
	it('revokes the grant and sweeps its tokens', async () => {
		const { env, grantId } = await damaged('unreadableRevoke');

		expect(await env.oauth.grants.revoke(env.user, grantId)).toBe(true);

		await expectClosed(env, grantId);
		expect(revocations(env)).toEqual([{ grantId, reason: 'user' }]);
		expect(JSON.stringify(env.events)).not.toContain(DAMAGED);
	}, 60_000);

	it('revokes it with all of the user', async () => {
		const { env, grantId } = await damaged('unreadableRevokeAll');

		expect(await env.oauth.grants.revokeAll(env.user)).toBe(1);

		await expectClosed(env, grantId);
	}, 60_000);

	it('revokes it with all of the client', async () => {
		const { env, grantId } = await damaged('unreadableRevokeClient');

		expect(await env.oauth.grants.revokeForClient('client-1')).toBe(1);

		await expectClosed(env, grantId);
	}, 60_000);

	it('revokes it with all of the bound object', async () => {
		const { env, grantId } = await damaged('unreadableRevokeBound', {
			bound: BOUND,
		});

		expect(await env.oauth.grants.revokeAllBound(env.user, BOUND)).toBe(1);

		await expectClosed(env, grantId);
		expect(revocations(env)).toEqual([{ grantId, reason: 'user.bound' }]);
	}, 60_000);

	it('revokes it when the approval that created it is undone', async () => {
		const { env, consent, grantId } = await damaged('unreadableUndoFirst');

		expect(await env.oauth.grants.undoApproval(env.user, consent.receipt)).toBe(
			'revoked',
		);

		await expectClosed(env, grantId);
	}, 60_000);

	it('revokes rather than restores when a widening approval is undone', async () => {
		const env = await setup(server, 'unreadableUndoWider');
		await env.consent('read', detailed);
		env.tick();
		const wider = await env.consent('read write', detailed);
		await damage(env, wider.grantId);

		expect(await env.oauth.grants.undoApproval(env.user, wider.receipt)).toBe(
			'revoked',
		);

		await expectClosed(env, wider.grantId);
		expect((await stored(env, wider.grantId))?.['authorizationDetails']).toBe(
			DAMAGED,
		);
		expect(revocations(env)).toEqual([
			{ grantId: wider.grantId, reason: 'approval.undone' },
		]);
	}, 60_000);
});

describe('listing a grant whose details cannot be read', () => {
	it('lists it, marked, beside a healthy one', async () => {
		const { env, grantId } = await damaged('unreadableList');
		const healthy = {
			id: 'zz-healthy',
			userId: env.user.id,
			clientId: 'client-2',
			resource: 'https://api.example.test',
			scopes: ['read'],
			authorizationDetails: [{ type: 'payment', amount: 1 }],
			createdAt: new Date(0),
			updatedAt: new Date(0),
			revokedAt: null,
		};
		await env.store.upsertGrant(healthy);

		const listed = await env.oauth.grants.list(env.user);

		expect(listed.map((grant) => grant.id).sort()).toEqual(
			[grantId, healthy.id].sort(),
		);
		const broken = listed.find((grant) => grant.id === grantId);
		expect(broken?.authorizationDetails).toEqual([]);
		expect(broken?.detailsUnreadable).toBe(true);
		const fine = listed.find((grant) => grant.id === healthy.id);
		expect(fine?.authorizationDetails).toEqual(healthy.authorizationDetails);
		expect(fine).not.toHaveProperty('detailsUnreadable');
	}, 60_000);
});

describe('administering a grant whose details cannot be read', () => {
	it('lists it, marked, for its client and its bound object', async () => {
		const { env, grantId } = await damaged('unreadableAdmin', { bound: BOUND });
		const healthy = {
			id: 'zz-healthy',
			userId: 'someone-else',
			clientId: 'client-1',
			resource: 'https://api.example.test',
			scopes: ['read'],
			authorizationDetails: [{ type: 'payment', amount: 1 }],
			bound: BOUND,
			createdAt: new Date(0),
			updatedAt: new Date(0),
			revokedAt: null,
		};
		await env.store.upsertGrant(healthy);

		for (const page of [
			await env.oauth.grants.listForClient('client-1'),
			await env.oauth.grants.listBound(BOUND),
		]) {
			const broken = page.items.find((grant) => grant.id === grantId);
			expect(broken?.authorizationDetails).toEqual([]);
			expect(broken?.detailsUnreadable).toBe(true);
			const fine = page.items.find((grant) => grant.id === healthy.id);
			expect(fine?.authorizationDetails).toEqual(healthy.authorizationDetails);
			expect(fine).not.toHaveProperty('detailsUnreadable');
		}
	}, 60_000);
});

/** A grant whose refresh token was rotated once, then its details damaged. */
async function rotated(name: string) {
	const env = await setup(server, name);
	await allowRefresh(env);
	const consent = await env.consent('read', detailed);
	const spent = (await env.exchange(consent.code)).refresh_token ?? '';
	const successor = (await env.refresh(spent)).refresh_token ?? '';
	await damage(env, consent.grantId);
	return { env, spent, successor, grantId: consent.grantId };
}

const reuses = (env: Env) =>
	env.events
		.filter((event) => event.type === 'oauth.refresh.reused')
		.map(({ data }) => data);

const rejection = (promise: Promise<unknown>) =>
	promise.catch((error: unknown) => error);

describe('a refresh token of a grant whose details cannot be read', () => {
	it('revokes the grant when a rotated one is replayed, once', async () => {
		const { env, spent, grantId } = await rotated('unreadableReuse');

		expect(await rejection(env.refresh(spent))).toMatchObject({
			code: 'invalid_grant',
		});

		await expectClosed(env, grantId);
		expect(reuses(env)).toEqual([{ grantId }]);
		expect(await rejection(env.refresh(spent))).toMatchObject({
			code: 'invalid_grant',
		});
		expect(reuses(env)).toHaveLength(1);
	}, 60_000);

	it('is answered invalid_grant once the grant is revoked', async () => {
		const { env, successor, grantId } = await rotated('unreadableGone');
		await env.oauth.grants.revoke(env.user, grantId);

		expect(await rejection(env.refresh(successor))).toMatchObject({
			code: 'invalid_grant',
		});
		expect(reuses(env)).toEqual([]);
	}, 60_000);
});

describe('using a grant whose details cannot be read', () => {
	it('refuses a refresh', async () => {
		const { env, tokens, grantId } = await damaged('unreadableRefresh');

		const refused = await env
			.refresh(tokens.refresh_token ?? '')
			.catch((error: unknown) => error);

		expect(refused).toMatchObject({ name: 'StoreFailure' });
		expect(await open(env, grantId)).toBe(2);
	}, 60_000);

	it('refuses a consent over it, which inherits and writes nothing', async () => {
		const { env, grantId } = await damaged('unreadableConsent');
		env.tick();

		const refused = await env
			.consent('read write')
			.catch((error: unknown) => error);

		expect(refused).toMatchObject({ name: 'StoreFailure' });
		const after = await stored(env, grantId);
		expect(after?.['authorizationDetails']).toBe(DAMAGED);
		expect(after?.['scopes']).toEqual(['read']);
	}, 60_000);

	it('takes a new consent once revoked, which inherits none', async () => {
		const { env, grantId } = await damaged('unreadableAgain');
		await env.oauth.grants.revoke(env.user, grantId);
		env.tick();

		const again = await env.consent('read');

		const grant = await env.store.findGrant(again.grantId);
		expect(grant?.revokedAt).toBeNull();
		expect(grant?.authorizationDetails).toBeUndefined();
	}, 60_000);
});
