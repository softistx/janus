import { describe, expect, it } from 'bun:test';
import {
	BOUND,
	codeOf,
	created,
	MINE,
	password,
	serviceKey,
	setup,
	signedUp,
	WORKSPACE,
} from './resolvers.fixtures';

describe('apiKeys', () => {
	it("answers the user's own keys bound to the asked object, oldest first, never another's", async () => {
		const h = setup();
		const ada = await signedUp(h, 'ada@example.test');
		const bob = await signedUp(h, 'bob@example.test');
		const first = await created(h, ada.as, { n: 'one', b: WORKSPACE });
		await created(h, ada.as, { n: 'elsewhere', b: 'w2' });
		const second = await created(h, ada.as, { n: 'two', b: WORKSPACE });
		await created(h, bob.as, { n: 'bob', b: WORKSPACE });
		const done = await h.ask(MINE, { b: WORKSPACE }, ada.as);
		const page = done.body.data?.['apiKeys'];
		expect(page.items.map((k: { id: string }) => k.id)).toEqual([
			first.id,
			second.id,
		]);
		expect(page.nextCursor).toBeNull();
		expect(JSON.stringify(page)).not.toContain(first.secret);
	});

	it('pages a bound list: a full page has a cursor, and the next page goes on from it', async () => {
		const h = setup();
		const ada = await signedUp(h, 'ada@example.test');
		const a = await created(h, ada.as, { n: 'a', b: WORKSPACE });
		await created(h, ada.as, { n: 'x', b: 'w2' });
		const b = await created(h, ada.as, { n: 'b', b: WORKSPACE });
		const one = (await h.ask(MINE, { b: WORKSPACE, l: 1 }, ada.as)).body.data?.[
			'apiKeys'
		];
		expect(one.items.map((k: { id: string }) => k.id)).toEqual([a.id]);
		expect(one.nextCursor).toBe(a.id);
		const two = (
			await h.ask(MINE, { b: WORKSPACE, l: 1, a: one.nextCursor }, ada.as)
		).body.data?.['apiKeys'];
		expect(two.items.map((k: { id: string }) => k.id)).toEqual([b.id]);
	});

	it('reads a bound page with one core call, and the unbound keys of a call that names no object', async () => {
		const h = setup();
		const ada = await signedUp(h, 'ada@example.test');
		const a = await created(h, ada.as, { n: 'a', b: WORKSPACE });
		await created(h, ada.as, { n: 'x', b: 'w2' });
		const free = await created(h, ada.as, { n: 'free' });
		h.calls.length = 0;

		const bound = await h.ask(MINE, { b: WORKSPACE }, ada.as);
		const listed = h.calls.filter((name) => name.startsWith('listUser'));
		h.calls.length = 0;
		const unbound = await h.ask(MINE, {}, ada.as);

		expect(
			bound.body.data?.['apiKeys'].items.map((k: { id: string }) => k.id),
		).toEqual([a.id]);
		expect(listed).toEqual(['listUserBoundApiKeys']);
		expect(
			unbound.body.data?.['apiKeys'].items.map((k: { id: string }) => k.id),
		).toEqual([free.id]);
		expect(h.calls.filter((name) => name.startsWith('listUser'))).toEqual([
			'listUserBoundApiKeys',
		]);
	});

	it("answers every own key when keys are not bound, with the core's paging", async () => {
		const h = setup({ binds: false });
		const ada = await signedUp(h, 'ada@example.test');
		const a = await created(h, ada.as, { n: 'a' });
		const b = await created(h, ada.as, { n: 'b' });
		const page = (await h.ask(MINE, { l: 1 }, ada.as)).body.data?.['apiKeys'];
		expect(page.items.map((k: { id: string }) => k.id)).toEqual([a.id]);
		const next = (await h.ask(MINE, { a: page.nextCursor }, ada.as)).body
			.data?.['apiKeys'];
		expect(next.items.map((k: { id: string }) => k.id)).toEqual([b.id]);
	});

	it('answers each status: ACTIVE, REVOKED, and EXPIRED once the clock passes expiresAt', async () => {
		const h = setup();
		const ada = await signedUp(h, 'ada@example.test');
		const kept = await created(h, ada.as, { n: 'kept', d: 365, b: WORKSPACE });
		const gone = await created(h, ada.as, { n: 'gone', d: 365, b: WORKSPACE });
		await created(h, ada.as, { n: 'short', d: 30, b: WORKSPACE });
		await h.auth.apiKeys.revoke(gone.id);
		h.clock.advance(31 * 86_400_000);
		const again = await h.auth.signIn({ email: 'ada@example.test', password });
		if (again.status !== 'signedIn') throw new Error('expected a session');
		const as = { authorization: `Bearer ${again.token}` };
		const items = (await h.ask(MINE, { b: WORKSPACE }, as)).body.data?.[
			'apiKeys'
		].items;
		expect(items.map((k: { status: string }) => k.status)).toEqual([
			'ACTIVE',
			'REVOKED',
			'EXPIRED',
		]);
		expect(items[0].id).toBe(kept.id);
		expect(items[1].revokedAt).not.toBeNull();
	});

	it('answers lastUsedAt once the key signed a request', async () => {
		const h = setup({ apiKey: true });
		const ada = await signedUp(h, 'ada@example.test');
		const key = await created(h, ada.as);
		await h.auth.authenticate(
			{ authorization: `Bearer ${key.secret}` },
			{ apiKey: true },
		);
		const items = (await h.ask(MINE, { b: WORKSPACE }, ada.as)).body.data?.[
			'apiKeys'
		].items;
		expect(items[0].lastUsedAt).toBe(new Date(h.clock.now()).toISOString());
	});

	it('tells authorize.list about the call, and answers NOT_FOUND when it refuses', async () => {
		const h = setup();
		const ada = await signedUp(h, 'ada@example.test');
		await h.ask(MINE, { b: WORKSPACE, l: 5 }, ada.as);
		expect(h.asked[0]).toEqual({
			hook: 'list',
			subject: {
				user: expect.objectContaining({ id: ada.user.id }),
				bound: { type: 'workspace', id: WORKSPACE },
				every: false,
				page: { limit: 5 },
			},
		});
		const refusing = setup({ authorize: { list: () => false } });
		const bob = await signedUp(refusing, 'bob@example.test');
		const done = await refusing.ask(MINE, { b: WORKSPACE }, bob.as);
		expect(codeOf(done.body)).toBe('NOT_FOUND');
	});

	it('refuses a malformed limit (BAD_USER_INPUT) and a bad cursor, and an anonymous caller', async () => {
		const h = setup();
		const ada = await signedUp(h, 'ada@example.test');
		const zero = await h.ask(MINE, { b: WORKSPACE, l: 0 }, ada.as);
		expect(zero.body.errors?.[0]?.extensions).toMatchObject({
			code: 'BAD_USER_INPUT',
			field: 'limit',
		});
		const cursor = await h.ask(MINE, { a: 'not-an-id' }, { ...ada.as });
		expect(codeOf(cursor.body)).toBe('INVALID_CURSOR');
		expect(codeOf((await h.ask(MINE, { b: WORKSPACE })).body)).toBe(
			'UNAUTHENTICATED',
		);
	});
});

describe('boundApiKeys', () => {
	it('answers every key bound to the object, whoever holds it, and no other', async () => {
		const h = setup();
		const ada = await signedUp(h, 'ada@example.test');
		const bob = await signedUp(h, 'bob@example.test');
		const a = await created(h, ada.as, { n: 'a', b: WORKSPACE });
		await created(h, ada.as, { n: 'x', b: 'w2' });
		const b = await created(h, bob.as, { n: 'b', b: WORKSPACE });
		const page = (await h.ask(BOUND, { b: WORKSPACE }, ada.as)).body.data?.[
			'boundApiKeys'
		];
		expect(
			page.items.map((k: { id: string; userId: string }) => [k.id, k.userId]),
		).toEqual([
			[a.id, ada.user.id],
			[b.id, bob.user.id],
		]);
		expect(h.asked.at(-1)).toMatchObject({
			hook: 'list',
			subject: { every: true, bound: { type: 'workspace', id: WORKSPACE } },
		});
	});

	it("leaves out the object's service keys: they have no holder to show", async () => {
		const h = setup();
		const ada = await signedUp(h, 'ada@example.test');
		const a = await created(h, ada.as, { n: 'a', b: WORKSPACE });
		await serviceKey(h, ada.as);
		const page = (await h.ask(BOUND, { b: WORKSPACE }, ada.as)).body.data?.[
			'boundApiKeys'
		];
		expect(page.items.map((k: { id: string }) => k.id)).toEqual([a.id]);
	});

	it('answers NOT_FOUND with no object, unknown object, or when authorize.list refuses', async () => {
		const h = setup({
			authorize: { list: ({ every }) => !every },
		});
		const ada = await signedUp(h, 'ada@example.test');
		expect(codeOf((await h.ask(BOUND, {}, ada.as)).body)).toBe('NOT_FOUND');
		expect(codeOf((await h.ask(BOUND, { b: 'nope' }, ada.as)).body)).toBe(
			'NOT_FOUND',
		);
		expect(codeOf((await h.ask(BOUND, { b: WORKSPACE }, ada.as)).body)).toBe(
			'NOT_FOUND',
		);
	});

	it('answers NOT_FOUND when keys are not bound', async () => {
		const h = setup({ binds: false });
		const ada = await signedUp(h, 'ada@example.test');
		expect(codeOf((await h.ask(BOUND, {}, ada.as)).body)).toBe('NOT_FOUND');
		expect(codeOf((await h.ask(BOUND, { b: WORKSPACE }, ada.as)).body)).toBe(
			'NOT_FOUND',
		);
	});
});
