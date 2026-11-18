import { describe, expect, it } from 'bun:test';
import {
	ada,
	clientId,
	codeOf,
	otherResource,
	query,
	resource,
	setup,
	tokenRequest,
} from '../../test/flow';

async function consent(
	env: ReturnType<typeof setup>,
	user: { id: string },
	overrides: Record<string, string> = {},
) {
	const { requestId } = await env.oauth.authorize(query(overrides));
	const done = await env.oauth.approve(user, requestId);
	return {
		grantId: done.grantId,
		tokens: await env.oauth.exchangeCode(
			tokenRequest(codeOf(done.redirectTo), overrides),
		),
	};
}

async function twoUsers() {
	const env = setup();
	await env.ready;
	const a = await env.auth.create(ada);
	const b = await env.auth.create({ email: 'bob@example.test', name: 'Bob' });
	return { ...env, a, b };
}

describe('grants', () => {
	it('lists the user own standing grants with the client name, oldest first', async () => {
		const env = await twoUsers();
		const one = await consent(env, env.a);
		env.clock.advance(1000);
		const two = await consent(env, env.a, {
			resource: otherResource,
			scope: 'read',
		});
		await consent(env, env.b);
		const listed = await env.oauth.grants.list(env.a);
		expect(listed.map((g) => g.id)).toEqual([one.grantId, two.grantId].sort());
		expect(listed.find((g) => g.id === one.grantId)).toMatchObject({
			clientId,
			clientName: 'Example client',
			resource,
			scopes: ['read', 'write'],
		});
		expect(await env.oauth.grants.list({ id: 'nobody' })).toEqual([]);
	});

	it('revoke takes back one grant and its tokens, and drops it from the list', async () => {
		const env = await twoUsers();
		const one = await consent(env, env.a);
		const two = await consent(env, env.a, {
			resource: otherResource,
			scope: 'read',
		});
		expect(await env.oauth.grants.revoke(env.a, one.grantId)).toBe(true);
		expect(
			await env.oauth.authenticate(
				new Headers({ authorization: `Bearer ${one.tokens.access_token}` }),
				{ resource },
			),
		).toBeNull();
		expect(
			await env.oauth
				.exchange({
					grant_type: 'refresh_token',
					refresh_token: one.tokens.refresh_token,
					client_id: clientId,
				})
				.catch((e) => e.code),
		).toBe('invalid_grant');
		expect((await env.oauth.grants.list(env.a)).map((g) => g.id)).toEqual([
			two.grantId,
		]);
		expect(await env.oauth.grants.revoke(env.a, one.grantId)).toBe(true); // again
	});

	it("revoke refuses another user's grant, and an unknown one, alike", async () => {
		const env = await twoUsers();
		const mine = await consent(env, env.a);
		expect(await env.oauth.grants.revoke(env.b, mine.grantId)).toBe(false);
		expect(await env.oauth.grants.revoke(env.b, 'unknown')).toBe(false);
		expect((await env.store.findGrant(mine.grantId))?.revokedAt).toBeNull();
		expect(await env.oauth.grants.list(env.a)).toHaveLength(1);
	});

	it('revokeAll revokes every grant of the user only, and counts the standing ones', async () => {
		const env = await twoUsers();
		await consent(env, env.a);
		const other = await consent(env, env.a, {
			resource: otherResource,
			scope: 'read',
		});
		const bobs = await consent(env, env.b);
		await env.oauth.grants.revoke(env.a, other.grantId);
		expect(await env.oauth.grants.revokeAll(env.a)).toBe(1);
		expect(await env.oauth.grants.revokeAll(env.a)).toBe(0);
		expect(await env.oauth.grants.list(env.a)).toEqual([]);
		expect(await env.oauth.grants.list(env.b)).toHaveLength(1);
		expect((await env.store.findGrant(bobs.grantId))?.revokedAt).toBeNull();
	});

	it('a new consent re-opens a revoked grant', async () => {
		const env = await twoUsers();
		const first = await consent(env, env.a);
		await env.oauth.grants.revoke(env.a, first.grantId);
		const again = await consent(env, env.a);
		expect(again.grantId).toBe(first.grantId);
		expect(await env.oauth.grants.list(env.a)).toHaveLength(1);
	});
	it('admin side: lists clients, lists a client grants of every user, revokes them with their tokens', async () => {
		const env = await twoUsers();
		const one = await consent(env, env.a);
		const two = await consent(env, env.b);

		const clients = await env.oauth.grants.listClients({ limit: 10 });
		expect(clients.items.map((c) => c.id)).toContain(clientId);
		expect(clients.nextCursor).toBeNull();

		const page = await env.oauth.grants.listForClient(clientId);
		expect(page.items.map((g) => g.id)).toEqual(
			[one.grantId, two.grantId].sort(),
		);
		expect(page.items[0]).toMatchObject({
			clientName: 'Example client',
			revokedAt: null,
		});
		expect(
			(await env.oauth.grants.listForClient(clientId, { limit: 1 })).nextCursor,
		).not.toBeNull();

		expect(await env.oauth.grants.revokeForClient(clientId)).toBe(2);
		expect(await env.oauth.grants.list(env.a)).toEqual([]);
		expect(await env.oauth.grants.list(env.b)).toEqual([]);
		expect(await env.oauth.grants.revokeForClient(clientId)).toBe(0);
		const after = await env.oauth.grants.listForClient(clientId);
		expect(after.items.every((g) => g.revokedAt !== null)).toBe(true);
		await expect(
			env.oauth.grants.listClients({ limit: 0 }),
		).rejects.toBeInstanceOf(TypeError);
	});
});

describe('grants carry the authorization details they hold (RFC 9396)', () => {
	it('lists, per grant, the details the user allowed, and none as an empty array', async () => {
		const { account, consented, detailsSetup, payment } = await import(
			'./authorization-details.fixtures'
		);
		const env = await detailsSetup();
		const { user } = await consented(env, {
			details: [payment, account],
			allow: [account],
		});
		const [view] = await env.oauth.grants.list(user);
		expect(view?.authorizationDetails).toEqual([account]);
		const [admin] = (await env.oauth.grants.listForClient(clientId)).items;
		expect(admin?.authorizationDetails).toEqual([account]);

		const plain = await twoUsers();
		await consent(plain, plain.a);
		const [none] = await plain.oauth.grants.list(plain.a);
		expect(none?.authorizationDetails).toEqual([]);
	});

	it('hands out a copy: changing the view leaves the stored grant as it was', async () => {
		const { consented, detailsSetup, payment } = await import(
			'./authorization-details.fixtures'
		);
		const env = await detailsSetup();
		const { user, grantId } = await consented(env, { details: [payment] });
		const [view] = await env.oauth.grants.list(user);
		(view?.authorizationDetails[0] as unknown as { amount: number }).amount =
			999;
		expect((await env.store.findGrant(grantId))?.authorizationDetails).toEqual([
			payment,
		]);
	});
});
