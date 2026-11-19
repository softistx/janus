import { describe, expect, it } from 'bun:test';
import { GraphQLError } from 'graphql';
import {
	codeOf,
	created,
	REVOKE,
	serviceKey,
	setup,
	signedUp,
	WORKSPACE,
} from './resolvers.fixtures';

describe('revokeApiKey', () => {
	it("revokes the caller's own key and answers it as stored; the key stops working", async () => {
		const h = setup({ apiKey: true });
		const ada = await signedUp(h, 'ada@example.test');
		const key = await created(h, ada.as);
		const done = await h.ask(REVOKE, { i: key.id, b: WORKSPACE }, ada.as);
		expect(done.body.data?.['revokeApiKey']).toMatchObject({
			id: key.id,
			status: 'REVOKED',
			revokedAt: new Date(h.clock.now()).toISOString(),
		});
		expect(h.asked.at(-1)).toMatchObject({
			hook: 'revoke',
			subject: { own: true, key: { id: key.id }, bound: { id: WORKSPACE } },
		});
		expect(
			await h.auth.authenticate(
				{ authorization: `Bearer ${key.secret}` },
				{ apiKey: true },
			),
		).toBeNull();
	});

	it('reads the key once before the revoke and once after, never the key history', async () => {
		const h = setup();
		const ada = await signedUp(h, 'ada@example.test');
		const key = await created(h, ada.as);
		h.calls.length = 0;

		await h.ask(REVOKE, { i: key.id, b: WORKSPACE }, ada.as);

		expect(h.calls.filter((name) => name === 'findApiKey')).toHaveLength(3);
		expect(h.calls.filter((name) => name.startsWith('listUser'))).toEqual([]);
	});

	it('is not an error on a revoked key', async () => {
		const h = setup();
		const ada = await signedUp(h, 'ada@example.test');
		const key = await created(h, ada.as);
		await h.ask(REVOKE, { i: key.id, b: WORKSPACE }, ada.as);
		const again = await h.ask(REVOKE, { i: key.id, b: WORKSPACE }, ada.as);
		expect(again.body.data?.['revokeApiKey'].status).toBe('REVOKED');
	});

	it("revokes another user's key bound to the object when authorize.revoke allows it", async () => {
		const h = setup({
			authorize: { revoke: ({ own, user }) => own === true || user.id !== '' },
		});
		const ada = await signedUp(h, 'ada@example.test');
		const bob = await signedUp(h, 'bob@example.test');
		const key = await created(h, bob.as);
		const done = await h.ask(REVOKE, { i: key.id, b: WORKSPACE }, ada.as);
		expect(done.body.data?.['revokeApiKey']).toMatchObject({
			id: key.id,
			userId: bob.user.id,
			status: 'REVOKED',
		});
	});

	it("answers NOT_FOUND for another user's unbound key, whatever authorize.revoke says", async () => {
		const h = setup();
		const ada = await signedUp(h, 'ada@example.test');
		const bob = await signedUp(h, 'bob@example.test');
		const key = await created(h, bob.as, { n: 'free' });

		const done = await h.ask(REVOKE, { i: key.id }, ada.as);

		expect(codeOf(done.body)).toBe('NOT_FOUND');
		const [stored] = (await h.auth.apiKeys.list(bob.user)).items;
		expect(stored?.revokedAt).toBeNull();
	});

	it("answers NOT_FOUND for another user's key when authorize.revoke refuses, and leaves it standing", async () => {
		const h = setup({ authorize: { revoke: ({ own }) => own === true } });
		const ada = await signedUp(h, 'ada@example.test');
		const bob = await signedUp(h, 'bob@example.test');
		const key = await created(h, bob.as);
		const done = await h.ask(REVOKE, { i: key.id, b: WORKSPACE }, ada.as);
		expect(codeOf(done.body)).toBe('NOT_FOUND');
		const [stored] = (await h.auth.apiKeys.list(bob.user)).items;
		expect(stored?.revokedAt).toBeNull();
	});

	it("answers NOT_FOUND for another user's key bound elsewhere, whatever authorize says", async () => {
		const h = setup();
		const ada = await signedUp(h, 'ada@example.test');
		const bob = await signedUp(h, 'bob@example.test');
		const key = await created(h, bob.as, { n: 'b', b: 'w2' });
		const done = await h.ask(REVOKE, { i: key.id, b: WORKSPACE }, ada.as);
		expect(codeOf(done.body)).toBe('NOT_FOUND');
		expect(h.asked.at(-1)).toEqual({
			hook: 'revoke',
			subject: {
				user: expect.objectContaining({ id: ada.user.id }),
				bound: { type: 'workspace', id: WORKSPACE },
			},
		});
	});

	it('answers NOT_FOUND for an unknown id; a GraphQLError authorize throws (a step-up) gets through', async () => {
		const h = setup({
			authorize: {
				revoke: () => {
					throw new GraphQLError('step up', {
						extensions: { code: 'STEP_UP_REQUIRED', http: { status: 403 } },
					});
				},
			},
		});
		const ada = await signedUp(h, 'ada@example.test');
		const unknown = await h.ask(REVOKE, { i: 'nope', b: WORKSPACE }, ada.as);
		expect(codeOf(unknown.body)).toBe('STEP_UP_REQUIRED');
		const plain = setup({
			authorize: {
				revoke: () => {
					throw new Error('reads subject.key');
				},
			},
		});
		const bob = await signedUp(plain, 'bob@example.test');
		const done = await plain.ask(REVOKE, { i: 'nope', b: WORKSPACE }, bob.as);
		expect(codeOf(done.body)).toBe('NOT_FOUND');
	});

	it("answers NOT_FOUND for the caller's own key bound to another object", async () => {
		const h = setup();
		const ada = await signedUp(h, 'ada@example.test');
		const key = await created(h, ada.as, { n: 'b', b: 'w2' });
		const done = await h.ask(REVOKE, { i: key.id, b: WORKSPACE }, ada.as);
		expect(codeOf(done.body)).toBe('NOT_FOUND');
	});

	it('revokes an own unbound key when keys are not bound', async () => {
		const h = setup({ binds: false });
		const ada = await signedUp(h, 'ada@example.test');
		const key = await created(h, ada.as, { n: 'a' });
		const done = await h.ask(REVOKE, { i: key.id }, ada.as);
		expect(done.body.data?.['revokeApiKey'].status).toBe('REVOKED');
		const bob = await signedUp(h, 'bob@example.test');
		const theirs = await h.ask(REVOKE, { i: key.id }, bob.as);
		expect(codeOf(theirs.body)).toBe('NOT_FOUND');
	});

	it('answers UNAUTHENTICATED for an anonymous request', async () => {
		const h = setup();
		const done = await h.ask(REVOKE, { i: 'x', b: WORKSPACE });
		expect(codeOf(done.body)).toBe('UNAUTHENTICATED');
	});

	it('answers NOT_FOUND for a service key and leaves it standing', async () => {
		const h = setup();
		const ada = await signedUp(h, 'ada@example.test');
		const id = await serviceKey(h, ada.as);
		const done = await h.ask(REVOKE, { i: id, b: WORKSPACE }, ada.as);
		expect(codeOf(done.body)).toBe('NOT_FOUND');
		expect((await h.auth.apiKeys.get(id))?.revokedAt).toBeNull();
	});
});
