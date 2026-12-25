import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { startMongo, type TestServer } from '../test/server';
import { beforeWrite, detailed, setup } from '../test/undo-server';

/**
 * The server over MongoDB: a consent whose standing grant changed before its
 * write, and what a later undo must not give back.
 */
let server: TestServer;

beforeAll(async () => {
	server = await startMongo();
}, 120_000);

afterAll(async () => {
	await server.stop();
}, 30_000);

describe('a consent whose standing grant changed before its write', () => {
	it('never gives back the scopes an undo took meanwhile', async () => {
		const env = await setup(server, 'serverStaleScopes');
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
		const env = await setup(server, 'serverStaleDetails');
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
		const env = await setup(server, 'serverStaleDevice');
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
		const env = await setup(server, 'serverSpentRace');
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
		const env = await setup(server, 'serverSpentRewound');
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
