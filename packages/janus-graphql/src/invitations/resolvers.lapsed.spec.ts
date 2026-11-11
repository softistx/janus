import { describe, expect, it, spyOn } from 'bun:test';
import type { InvitationSubject } from './index';
import { type Harness, owner, SCOPE, setup } from './resolvers.fixtures';

const DAY = 86_400_000;
const LAPSED_BY = `query($s: String!, $l: JanusInvitationLapsed, $n: Int) {
	invitations(scope: $s, lapsed: $l, limit: $n) { items { email } nextCursor totalCount }
}`;

/** `a` lapsed (issued 8 days ago), `b` live. */
async function seeded() {
	const subjects: InvitationSubject[] = [];
	const h = setup({
		resolvers: {
			authorize: (_action, subject) => {
				subjects.push(subject);
				return true;
			},
		},
	});
	const issue = (email: string) =>
		h.auth.invitations.issue({
			scope: SCOPE,
			email,
			name: 'Grace',
			role: 'member',
			invitedBy: null,
		});
	await issue('a@example.test');
	h.clock.advance(8 * DAY);
	await issue('b@example.test');
	// Signed up last, so the session has not outlived the clock's jump.
	const { as } = await owner(h);
	subjects.length = 0;
	return { h, as, subjects };
}

const emails = (
	done: Awaited<ReturnType<Harness['ask']>>,
): string[] | undefined =>
	done.body.data?.['invitations'].items.map((i: { email: string }) => i.email);

describe('invitationResolvers: lapsed', () => {
	it('leaves lapsed invitations out with EXCLUDE, keeps only them with ONLY, and totalCount follows', async () => {
		const { h, as } = await seeded();
		const all = await h.ask(LAPSED_BY, { s: SCOPE }, as);
		expect(emails(all)).toEqual(['a@example.test', 'b@example.test']);
		expect(all.body.data?.['invitations'].totalCount).toBe(2);

		const excluded = await h.ask(LAPSED_BY, { s: SCOPE, l: 'EXCLUDE' }, as);
		expect(emails(excluded)).toEqual(['b@example.test']);
		expect(excluded.body.data?.['invitations'].totalCount).toBe(1);

		const only = await h.ask(LAPSED_BY, { s: SCOPE, l: 'ONLY' }, as);
		expect(emails(only)).toEqual(['a@example.test']);
		expect(only.body.data?.['invitations'].totalCount).toBe(1);
	});

	it('counts with the same filter, and hands it to authorize as the core’s value', async () => {
		const { h, as, subjects } = await seeded();
		const count = spyOn(h.auth.invitations, 'count');
		await h.ask(LAPSED_BY, { s: SCOPE, l: 'ONLY' }, as);
		expect(count).toHaveBeenCalledWith(SCOPE, { lapsed: 'only' });
		expect(subjects[0]?.page).toEqual({ lapsed: 'only' });
	});

	it('binds the cursor to the lapsed value', async () => {
		const { h, as } = await seeded();
		const first = await h.ask(LAPSED_BY, { s: SCOPE, n: 1 }, as);
		const cursor = first.body.data?.['invitations'].nextCursor;
		const replay = await h.ask(
			`query($s: String!, $a: String) { invitations(scope: $s, lapsed: ONLY, after: $a) { items { email } } }`,
			{ s: SCOPE, a: cursor },
			as,
		);
		expect(replay.status).toBe(400);
		expect(replay.body.errors?.[0]?.extensions?.['code']).toBe(
			'BAD_USER_INPUT',
		);
	});

	it('refuses another value before the resolver runs', async () => {
		const { h, as } = await seeded();
		const done = await h.ask(LAPSED_BY, { s: SCOPE, l: 'ALL' }, as);
		expect(done.body.errors?.[0]?.message).toContain('JanusInvitationLapsed');
	});
});
