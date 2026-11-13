import { describe, expect, it } from 'bun:test';
import { GraphQLError } from 'graphql';
import {
	CREATE,
	codeOf,
	created,
	MINE,
	REVOKE,
	setup,
	signedUp,
	WORKSPACE,
} from './resolvers.fixtures';

const ids = (page: { items: { id: string }[] }) => page.items.map((k) => k.id);

describe('the bound hook', () => {
	it('answers only unbound keys from apiKeys when the call names no object', async () => {
		const h = setup();
		const ada = await signedUp(h, 'ada@example.test');
		const loose = await created(h, ada.as, { n: 'loose' });
		await created(h, ada.as, { n: 'bound', b: WORKSPACE });
		const page = (await h.ask(MINE, {}, ada.as)).body.data?.['apiKeys'];
		expect(ids(page)).toEqual([loose.id]);
		expect(page.items[0].bound).toBeNull();
	});

	it('may name the object from the context when the argument is absent', async () => {
		const h = setup({
			resolvers: {
				bound: (asked, ctx) => {
					const id = asked ?? ctx.request?.headers.get('x-workspace') ?? null;
					return id === null ? null : { type: 'workspace', id };
				},
			},
		});
		const ada = await signedUp(h, 'ada@example.test');
		const as = { ...ada.as, 'x-workspace': WORKSPACE };
		const done = await h.ask(CREATE, { n: 'CLI' }, as);
		expect(done.body.data?.['createApiKey'].apiKey.bound).toEqual({
			type: 'workspace',
			id: WORKSPACE,
		});
		const page = (await h.ask(MINE, {}, as)).body.data?.['apiKeys'];
		expect(page.items).toHaveLength(1);
	});

	it('answers the GraphQLError the hook throws as it is', async () => {
		const h = setup({
			resolvers: {
				bound: () => {
					throw new GraphQLError('no such tenant here', {
						extensions: { code: 'FORBIDDEN', http: { status: 403 } },
					});
				},
			},
		});
		const ada = await signedUp(h, 'ada@example.test');
		const done = await h.ask(MINE, { b: WORKSPACE }, ada.as);
		expect(done.status).toBe(403);
		expect(codeOf(done.body)).toBe('FORBIDDEN');
	});
});

describe('past one page of the core', () => {
	it('lists and revokes a bound key that comes after more than 100 others', async () => {
		const h = setup();
		const ada = await signedUp(h, 'ada@example.test');
		for (let i = 0; i < 105; i++) {
			// Revoked at once: a revoked key does not count towards maxActive.
			const filler = await created(h, ada.as, { n: `k${i}`, b: 'w2' });
			await h.auth.apiKeys.revoke(filler.id);
		}
		const last = await created(h, ada.as, { n: 'last', b: WORKSPACE });
		const page = (await h.ask(MINE, { b: WORKSPACE }, ada.as)).body.data?.[
			'apiKeys'
		];
		expect(ids(page)).toEqual([last.id]);
		expect(page.nextCursor).toBeNull();
		const done = await h.ask(REVOKE, { i: last.id, b: WORKSPACE }, ada.as);
		expect(done.body.data?.['revokeApiKey'].status).toBe('REVOKED');
	});
});
