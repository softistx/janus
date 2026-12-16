import { describe, expect, it } from 'bun:test';
import {
	ada,
	bearer,
	clientId,
	codeOf,
	otherResource,
	query,
	resource,
	setup,
	tokenRequest,
} from '../../test/flow';
import { createMemoryOAuthStore } from '../store/memory';

const W1 = { type: 'workspace', id: 'w-1' } as const;
const W2 = { type: 'workspace', id: 'w-2' } as const;

type Env = ReturnType<typeof setup>;

/** A memory store without the `bound` capability. */
function withoutBound() {
	const { listBoundGrants: _gone, ...store } = createMemoryOAuthStore();
	return store;
}

async function consent(
	env: Env,
	user: { id: string },
	bound?: { type: string; id: string },
	overrides: Record<string, string> = {},
) {
	const { requestId } = await env.oauth.authorize(query(overrides));
	const done = await env.oauth.approve(user, requestId, {
		...(bound === undefined ? {} : { bound }),
	});
	const tokens = await env.oauth.exchangeCode(
		tokenRequest(codeOf(done.redirectTo), overrides),
	);
	return { grantId: done.grantId, token: tokens.access_token };
}

/** Signed in, on a store without the `bound` capability that holds the example client. */
async function signedInWithout() {
	const store = withoutBound();
	const env = await signedIn({ store });
	const client = await env.store.findClient(clientId);
	if (client !== null) await store.upsertClient(client);
	return env;
}

async function signedIn(overrides?: Parameters<typeof setup>[0]) {
	const env = setup(overrides);
	await env.ready;
	const a = await env.auth.create(ada);
	const b = await env.auth.create({ email: 'bob@example.test', name: 'Bob' });
	return { ...env, a, b };
}

const authenticated = (env: Env, token: string) =>
	env.oauth.authenticate(bearer(token), { resource });

describe('approve with a bound object', () => {
	it('keeps the bound object on the grant and its tokens', async () => {
		const env = await signedIn();
		const { grantId, token } = await consent(env, env.a, W1);
		expect((await env.store.findGrant(grantId))?.bound).toEqual(W1);
		expect((await authenticated(env, token))?.bound).toEqual(W1);
	});

	it('stores only the type and id of the bound object', async () => {
		const env = await signedIn();
		const { grantId } = await consent(env, env.a, {
			...W1,
			extra: 'dropped',
		} as typeof W1);
		expect((await env.store.findGrant(grantId))?.bound).toEqual(W1);
	});

	it('rebinding the grant to another object revokes the tokens it opened', async () => {
		const env = await signedIn();
		const first = await consent(env, env.a, W1);
		const second = await consent(env, env.a, W2);
		expect(second.grantId).not.toBe(first.grantId);
		expect(await authenticated(env, first.token)).toBeNull();
		expect((await authenticated(env, second.token))?.bound).toEqual(W2);
	});

	it('approving without a bound object unbinds the grant and revokes its tokens', async () => {
		const env = await signedIn();
		const first = await consent(env, env.a, W1);
		const second = await consent(env, env.a);
		expect(await authenticated(env, first.token)).toBeNull();
		expect((await authenticated(env, second.token))?.bound).toBeNull();
		expect((await env.store.findGrant(second.grantId))?.bound).toBeUndefined();
	});

	it('approving again for the same object keeps the tokens', async () => {
		const env = await signedIn();
		const first = await consent(env, env.a, W1);
		await consent(env, env.a, { ...W1 });
		expect((await authenticated(env, first.token))?.bound).toEqual(W1);
	});

	it('refuses a bound of the wrong shape with a TypeError and leaves the request pending', async () => {
		const env = await signedIn();
		const { requestId } = await env.oauth.authorize(query());
		for (const bound of [
			{ type: '', id: 'w-1' },
			{ type: 'workspace', id: '' },
			{ type: 'x'.repeat(65), id: 'w-1' },
			{ type: 'workspace', id: 'x'.repeat(201) },
			{ type: 'workspace', id: 'w\u00001' },
			{ type: 'workspace', id: '\ud800' },
			{ type: 'workspace' },
			'workspace:w-1',
		]) {
			await expect(
				env.oauth.approve(env.a, requestId, {
					bound: bound as unknown as typeof W1,
				}),
			).rejects.toBeInstanceOf(TypeError);
		}
		const done = await env.oauth.approve(env.a, requestId);
		expect(done.grantId).toBeString();
	});

	it('refuses a bound with a TypeError on a store without listBoundGrants', async () => {
		const env = await signedInWithout();
		const { requestId } = await env.oauth.authorize(query());
		await expect(
			env.oauth.approve(env.a, requestId, { bound: W1 }),
		).rejects.toThrow(/listBoundGrants/);
	});
});

describe('grants by bound object', () => {
	it('list keeps only the grants bound to the object, and answers each bound', async () => {
		const env = await signedIn();
		const one = await consent(env, env.a, W1);
		const two = await consent(env, env.a, undefined, {
			resource: otherResource,
			scope: 'read',
		});
		expect(
			(await env.oauth.grants.list(env.a, { bound: W1 })).map((g) => g.id),
		).toEqual([one.grantId]);
		const all = await env.oauth.grants.list(env.a);
		expect(all.find((g) => g.id === one.grantId)?.bound).toEqual(W1);
		expect(all.find((g) => g.id === two.grantId)?.bound).toBeNull();
		expect(await env.oauth.grants.list(env.a, { bound: W2 })).toEqual([]);
		expect(
			await env.oauth.grants.list(env.a, {
				bound: { type: '', id: '' },
			}),
		).toEqual([]);
	});

	it("revokeAllBound revokes the user's grants bound to the object, and their tokens, only", async () => {
		const env = await signedIn();
		const bound = await consent(env, env.a, W1);
		const other = await consent(env, env.a, undefined, {
			resource: otherResource,
			scope: 'read',
		});
		const bobs = await consent(env, env.b, W1);
		expect(await env.oauth.grants.revokeAllBound(env.a, W1)).toBe(1);
		expect(await authenticated(env, bound.token)).toBeNull();
		expect(await authenticated(env, bobs.token)).not.toBeNull();
		expect((await env.oauth.grants.list(env.a)).map((g) => g.id)).toEqual([
			other.grantId,
		]);
		expect(await env.oauth.grants.revokeAllBound(env.a, W1)).toBe(0);
		expect(
			await env.oauth.grants.revokeAllBound(env.a, {
				type: 'workspace',
				id: '',
			}),
		).toBe(0);
	});

	it("listBound pages the object's grants, whoever allowed them, standing and revoked", async () => {
		const env = await signedIn();
		const mine = await consent(env, env.a, W1);
		const bobs = await consent(env, env.b, W1);
		await consent(env, env.a, W2, {
			resource: otherResource,
			scope: 'read',
		});
		await env.oauth.grants.revoke(env.b, bobs.grantId);
		const first = await env.oauth.grants.listBound(W1, { limit: 1 });
		const second = await env.oauth.grants.listBound(W1, {
			limit: 1,
			cursor: first.nextCursor ?? undefined,
		});
		const items = [...first.items, ...second.items];
		expect(items.map((g) => g.id)).toEqual([mine.grantId, bobs.grantId].sort());
		expect(second.nextCursor).toBeNull();
		expect(items.find((g) => g.id === mine.grantId)).toMatchObject({
			userId: env.a.id,
			clientName: 'Example client',
			bound: W1,
			revokedAt: null,
		});
		expect(items.find((g) => g.id === bobs.grantId)?.revokedAt).toBeInstanceOf(
			Date,
		);
		expect(
			await env.oauth.grants.listBound({ type: 'workspace', id: '' }),
		).toEqual({ items: [], nextCursor: null });
	});

	it('listBound is a TypeError on a store without listBoundGrants', async () => {
		const env = await signedInWithout();
		await expect(env.oauth.grants.listBound(W1)).rejects.toThrow(
			/listBoundGrants/,
		);
	});
});
