import { describe, expect, it } from 'bun:test';
import {
	invited,
	LIST,
	owner,
	REVOKE,
	SCOPE,
	setup,
} from './resolvers.fixtures';

describe('invitationResolvers: invitations', () => {
	it('lists a scope oldest first, filtered by status, paged, asking authorize for list', async () => {
		const h = setup();
		const { as } = await owner(h);
		const emails = ['a@example.test', 'b@example.test', 'c@example.test'];
		const ids: string[] = [];
		for (const email of emails) {
			h.clock.advance(1000);
			ids.push((await invited(h, email, as)).id);
		}
		await h.ask(REVOKE, { s: SCOPE, i: ids[1] }, as);
		h.asked.length = 0;

		const all = await h.ask(LIST, { s: SCOPE }, as);
		expect(h.asked).toEqual(['list']);
		expect(
			all.body.data?.['invitations'].items.map(
				(i: { email: string }) => i.email,
			),
		).toEqual(emails);
		expect(all.body.data?.['invitations'].nextCursor).toBeNull();

		const revoked = await h.ask(LIST, { s: SCOPE, st: 'revoked' }, as);
		expect(revoked.body.data?.['invitations'].items).toEqual([
			{ id: ids[1], email: 'b@example.test', status: 'revoked' },
		]);

		const first = await h.ask(LIST, { s: SCOPE, l: 2 }, as);
		const page = first.body.data?.['invitations'];
		expect(page.items).toHaveLength(2);
		expect(page.nextCursor).not.toBeNull();
		const second = await h.ask(
			LIST,
			{ s: SCOPE, l: 2, a: page.nextCursor },
			as,
		);
		expect(
			second.body.data?.['invitations'].items.map((i: { id: string }) => i.id),
		).toEqual([ids[2]]);
		expect(second.body.data?.['invitations'].nextCursor).toBeNull();
	});

	it('refuses a cursor replayed against another filter with BAD_USER_INPUT 400', async () => {
		const h = setup();
		const { as } = await owner(h);
		for (const email of ['a@example.test', 'b@example.test']) {
			h.clock.advance(1000);
			await invited(h, email, as);
		}
		const first = await h.ask(LIST, { s: SCOPE, st: 'pending', l: 1 }, as);
		const cursor = first.body.data?.['invitations'].nextCursor;
		expect(cursor).not.toBeNull();

		const replay = await h.ask(
			LIST,
			{ s: SCOPE, st: 'revoked', l: 1, a: cursor },
			as,
		);
		expect(replay.status).toBe(400);
		expect(replay.body.errors?.[0]?.extensions?.['code']).toBe(
			'BAD_USER_INPUT',
		);
		expect(replay.body.errors?.[0]?.extensions?.['field']).toBe('after');
	});

	it('names the after argument on a cursor this package did not mint', async () => {
		const h = setup();
		const { as } = await owner(h);
		const done = await h.ask(LIST, { s: SCOPE, a: 'not-a-cursor' }, as);
		expect(done.body.errors?.[0]?.extensions?.['code']).toBe('INVALID_CURSOR');
		expect(done.body.errors?.[0]?.extensions?.['field']).toBe('after');
	});

	it('refuses a bad status or limit with BAD_USER_INPUT 400', async () => {
		const h = setup();
		const { as } = await owner(h);
		const cases = [
			[{ st: 'lapsed' }, 'status'],
			[{ l: 0 }, 'limit'],
			[{ l: -3 }, 'limit'],
		] as const;
		for (const [variables, field] of cases) {
			const done = await h.ask(LIST, { s: SCOPE, ...variables }, as);
			expect(done.status).toBe(400);
			expect(done.body.errors?.[0]?.extensions?.['code']).toBe(
				'BAD_USER_INPUT',
			);
			expect(done.body.errors?.[0]?.extensions?.['field']).toBe(field);
		}
	});

	it('answers NOT_FOUND for a scope authorize refuses, and UNAUTHENTICATED anonymously', async () => {
		const h = setup();
		const { as } = await owner(h);
		const refused = await h.ask(LIST, { s: 'elsewhere' }, as);
		expect(refused.body.errors?.[0]?.extensions?.['code']).toBe('NOT_FOUND');
		const anonymous = await h.ask(LIST, { s: SCOPE });
		expect(anonymous.body.errors?.[0]?.extensions?.['code']).toBe(
			'UNAUTHENTICATED',
		);
	});
	it('answers invitedBy null for an invitation the system issued', async () => {
		const h = setup();
		const { as } = await owner(h);
		await h.auth.invitations.issue({
			scope: SCOPE,
			email: 'admin@example.test',
			name: 'Admin',
			role: 'admin',
			invitedBy: null,
		});

		const done = await h.ask(
			'query($s: String!) { invitations(scope: $s) { items { email invitedBy } } }',
			{ s: SCOPE },
			as,
		);

		expect(done.body.errors).toBeUndefined();
		expect(done.body.data?.['invitations'].items).toEqual([
			{ email: 'admin@example.test', invitedBy: null },
		]);
	});
});
