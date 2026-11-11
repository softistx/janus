import { describe, expect, it, spyOn } from 'bun:test';
import { invitationResolvers } from './index';
import { invited, owner, REVOKE, SCOPE, setup } from './resolvers.fixtures';

const COUNTED = `query($s: String!, $st: String, $r: String, $f: String, $l: Int) {
	invitations(scope: $s, status: $st, role: $r, ref: $f, limit: $l) { items { email } totalCount }
}`;
const ITEMS_ONLY = `query($s: String!) { invitations(scope: $s) { items { email } } }`;
const ISSUE_AS = `mutation($s: String!, $e: String!, $r: String!, $f: String, $t: String) {
	issueInvitation(scope: $s, email: $e, name: "Grace", role: $r, ref: $f, type: $t) {
		invitation { email role ref type }
	}
}`;
const REF_TYPE = `query($s: String!) { invitations(scope: $s) { items { email ref type } } }`;

describe('invitationResolvers: totalCount', () => {
	it('counts the scope with the filters, whatever the paging', async () => {
		const h = setup();
		const { as } = await owner(h);
		const issue = (e: string, r: string, f: string | null) =>
			h.ask(ISSUE_AS, { s: SCOPE, e, r, f }, as);
		await issue('a@example.test', 'member', 'crm-1');
		await issue('b@example.test', 'admin', 'crm-1');
		await issue('c@example.test', 'member', 'crm-2');
		const revoked = await invited(h, 'd@example.test', as);
		await h.ask(REVOKE, { s: SCOPE, i: revoked.id }, as);

		const total = (variables: Record<string, unknown>) =>
			h.ask(COUNTED, { s: SCOPE, ...variables }, as).then((done) => {
				expect(done.body.errors).toBeUndefined();
				return done.body.data?.['invitations'].totalCount as number;
			});

		expect(await total({})).toBe(4);
		expect(await total({ l: 1 })).toBe(4);
		expect(await total({ st: 'revoked' })).toBe(1);
		expect(await total({ st: 'pending', r: 'member' })).toBe(2);
		expect(await total({ f: 'crm-1' })).toBe(2);
		expect(await total({ r: 'member', f: 'crm-1', l: 1 })).toBe(1);
	});

	it('does not count when totalCount is not selected', async () => {
		const h = setup();
		const { as } = await owner(h);
		await invited(h, 'a@example.test', as);
		const count = spyOn(h.auth.invitations, 'count');

		await h.ask(ITEMS_ONLY, { s: SCOPE }, as);
		expect(count).not.toHaveBeenCalled();

		await h.ask(COUNTED, { s: SCOPE, r: 'member' }, as);
		expect(count).toHaveBeenCalledTimes(1);
		expect(count).toHaveBeenCalledWith(SCOPE, { role: 'member' });
	});

	it('asks authorize once for list and answers NOT_FOUND for a refused scope', async () => {
		const h = setup();
		const { as } = await owner(h);
		h.asked.length = 0;
		await h.ask(COUNTED, { s: SCOPE }, as);
		expect(h.asked).toEqual(['list']);
		const refused = await h.ask(COUNTED, { s: 'elsewhere' }, as);
		expect(refused.body.errors?.[0]?.extensions?.['code']).toBe('NOT_FOUND');
	});
});

describe('invitationResolvers: totalCount on a page of your own', () => {
	it('fails with a clear error, not a crash on undefined', async () => {
		const h = setup();
		const resolvers = invitationResolvers({
			auth: h.auth,
			authorize: () => true,
			answerCode: true,
		});
		await expect(
			resolvers.JanusInvitationPage.totalCount({
				items: [],
				nextCursor: null,
			} as never),
		).rejects.toThrow(
			'totalCount is answered only on pages `invitations` returns',
		);
	});
});

describe('invitationResolvers: ref and type', () => {
	it('stores and answers ref and type, and lets authorize see them', async () => {
		const seen: unknown[] = [];
		const h = setup({
			resolvers: {
				authorize: (action, { input }) => {
					if (action === 'issue') seen.push(input);
					return true;
				},
			},
		});
		const { as } = await owner(h);
		const done = await h.ask(
			ISSUE_AS,
			{ s: SCOPE, e: 'a@example.test', r: 'member', f: 'crm-1', t: 'user' },
			as,
		);
		expect(done.body.errors).toBeUndefined();
		expect(done.body.data?.['issueInvitation'].invitation).toEqual({
			email: 'a@example.test',
			role: 'member',
			ref: 'crm-1',
			type: 'user',
		});
		expect(seen[0]).toMatchObject({ ref: 'crm-1', type: 'user' });
		const listed = await h.ask(REF_TYPE, { s: SCOPE }, as);
		expect(listed.body.data?.['invitations'].items).toEqual([
			{ email: 'a@example.test', ref: 'crm-1', type: 'user' },
		]);
	});

	it('omits ref and type from authorize when not given, and answers ref null', async () => {
		const seen: Record<string, unknown>[] = [];
		const h = setup({
			resolvers: {
				authorize: (action, { input }) => {
					if (action === 'issue') seen.push({ ...input });
					return true;
				},
			},
		});
		const { as } = await owner(h);
		await h.ask(ISSUE_AS, { s: SCOPE, e: 'a@example.test', r: 'member' }, as);
		expect('ref' in (seen[0] ?? {})).toBe(false);
		expect('type' in (seen[0] ?? {})).toBe(false);
		const listed = await h.ask(REF_TYPE, { s: SCOPE }, as);
		expect(listed.body.data?.['invitations'].items[0]).toMatchObject({
			ref: null,
			type: 'user',
		});
	});

	it('answers INVITATION_INVALID on type for a type the instance does not list', async () => {
		const h = setup();
		const { as } = await owner(h);
		const done = await h.ask(
			ISSUE_AS,
			{ s: SCOPE, e: 'a@example.test', r: 'member', t: 'ghost' },
			as,
		);
		expect(done.body.errors?.[0]?.extensions?.['code']).toBe(
			'INVITATION_INVALID',
		);
		expect(done.body.errors?.[0]?.extensions?.['field']).toBe('type');
	});
});
