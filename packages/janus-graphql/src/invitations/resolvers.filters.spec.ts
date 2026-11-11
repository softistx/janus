import { describe, expect, it } from 'bun:test';
import type { InvitationSubject } from './index';
import { ISSUE, owner, SCOPE, setup } from './resolvers.fixtures';

const LIST_BY = `query($s: String!, $st: String, $r: String, $f: String, $o: JanusInvitationOrder, $l: Int, $a: String) {
	invitations(scope: $s, status: $st, role: $r, ref: $f, order: $o, limit: $l, after: $a) { items { email role ref } nextCursor }
}`;
const ISSUE_AS = `mutation($s: String!, $e: String!, $r: String!, $f: String) {
	issueInvitation(scope: $s, email: $e, name: "Grace", role: $r, ref: $f) { invitation { id email role ref } }
}`;

/** A harness whose `authorize` keeps what it was asked. */
function recording() {
	const subjects: InvitationSubject[] = [];
	const h = setup({
		resolvers: {
			authorize: (_action, subject) => {
				subjects.push(subject);
				return true;
			},
		},
	});
	return { h, subjects };
}

describe('invitationResolvers: order, role and ref filters', () => {
	it('lists oldest first by default, newest first with NEWEST, paging in that order', async () => {
		const { h } = recording();
		const { as } = await owner(h);
		const emails = ['a@example.test', 'b@example.test', 'c@example.test'];
		for (const e of emails) {
			h.clock.advance(1000);
			await h.ask(ISSUE, { s: SCOPE, e }, as);
		}
		const read = (done: Awaited<ReturnType<typeof h.ask>>) =>
			done.body.data?.['invitations'].items.map(
				(i: { email: string }) => i.email,
			);

		expect(read(await h.ask(LIST_BY, { s: SCOPE }, as))).toEqual(emails);
		expect(read(await h.ask(LIST_BY, { s: SCOPE, o: 'OLDEST' }, as))).toEqual(
			emails,
		);
		expect(read(await h.ask(LIST_BY, { s: SCOPE, o: 'NEWEST' }, as))).toEqual(
			[...emails].reverse(),
		);

		const first = await h.ask(LIST_BY, { s: SCOPE, o: 'NEWEST', l: 2 }, as);
		const next = await h.ask(
			LIST_BY,
			{
				s: SCOPE,
				o: 'NEWEST',
				l: 2,
				a: first.body.data?.['invitations'].nextCursor,
			},
			as,
		);
		expect(read(next)).toEqual(['a@example.test']);
	});

	it('filters by role and ref, and hands them and the order to authorize', async () => {
		const { h, subjects } = recording();
		const { as } = await owner(h);
		const issue = (e: string, r: string, f: string | null) =>
			h.ask(ISSUE_AS, { s: SCOPE, e, r, f }, as);
		await issue('a@example.test', 'member', 'crm-1');
		await issue('b@example.test', 'admin', 'crm-1');
		await issue('c@example.test', 'member', 'crm-2');
		await issue('d@example.test', 'member', null);
		subjects.length = 0;

		const done = await h.ask(
			LIST_BY,
			{ s: SCOPE, st: 'pending', r: 'member', f: 'crm-1', o: 'NEWEST' },
			as,
		);
		expect(done.body.data?.['invitations'].items).toEqual([
			{ email: 'a@example.test', role: 'member', ref: 'crm-1' },
		]);
		expect(subjects[0]?.page).toEqual({
			status: 'pending',
			role: 'member',
			ref: 'crm-1',
			order: 'desc',
		});

		const byRole = await h.ask(LIST_BY, { s: SCOPE, r: 'admin' }, as);
		expect(byRole.body.data?.['invitations'].items).toHaveLength(1);
		expect(subjects.at(-1)?.page).toEqual({ role: 'admin' });
	});

	it('refuses an empty role or ref with BAD_USER_INPUT 400, before authorize', async () => {
		const { h, subjects } = recording();
		const { as } = await owner(h);
		const cases = [
			[{ r: '' }, 'role'],
			[{ f: '' }, 'ref'],
		] as const;
		for (const [variables, field] of cases) {
			const done = await h.ask(LIST_BY, { s: SCOPE, ...variables }, as);
			expect(done.status).toBe(400);
			expect(done.body.errors?.[0]?.extensions?.['code']).toBe(
				'BAD_USER_INPUT',
			);
			expect(done.body.errors?.[0]?.extensions?.['field']).toBe(field);
		}
		expect(subjects).toHaveLength(0);
	});

	it('refuses a bad order value before the resolver runs', async () => {
		const { h } = recording();
		const { as } = await owner(h);
		const done = await h.ask(LIST_BY, { s: SCOPE, o: 'SIDEWAYS' }, as);
		expect(done.body.errors).toBeDefined();
	});
});
