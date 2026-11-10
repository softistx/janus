import { describe, expect, it } from 'bun:test';
import { invitationResolvers } from './index';
import {
	ISSUE,
	invited,
	owner,
	PREVIEW,
	RESEND,
	REVOKE,
	SCOPE,
	setup,
} from './resolvers.fixtures';

describe('invitationResolvers: issue, resend, revoke', () => {
	it('issues through the hook, answers no code, no-store, and the owner as inviter', async () => {
		const h = setup();
		const { user, as } = await owner(h);
		const done = await h.ask(ISSUE, { s: SCOPE, e: 'grace@example.test' }, as);
		const issued = done.body.data?.['issueInvitation'];
		expect(issued.code).toBeNull();
		expect(issued.invitation).toMatchObject({
			scope: SCOPE,
			email: 'grace@example.test',
			name: 'Grace',
			role: 'member',
			locale: 'fr',
			status: 'pending',
			invitedBy: user.id,
			acceptedBy: null,
		});
		expect(new Date(issued.invitation.expiresAt).getTime()).toBeGreaterThan(
			h.clock.now().getTime(),
		);
		expect(done.headers.get('cache-control')).toBe('no-store');
		expect(h.sent).toHaveLength(1);
		expect(h.sent[0]).toMatchObject({
			action: 'issue',
			email: 'grace@example.test',
		});
		expect(h.asked).toEqual(['issue']);
	});

	it('answers the code too with answerCode', async () => {
		const h = setup({ resolvers: { answerCode: true } });
		const { as } = await owner(h);
		const done = await h.ask(ISSUE, { s: SCOPE, e: 'grace@example.test' }, as);
		expect(done.body.data?.['issueInvitation'].code).toBe(h.sent[0]?.code);
		expect(done.headers.get('cache-control')).toBe('no-store');
	});

	it('answers an anonymous request UNAUTHENTICATED', async () => {
		const h = setup();
		const done = await h.ask(ISSUE, { s: SCOPE, e: 'grace@example.test' });
		expect(done.status).toBe(401);
		expect(done.body.errors?.[0]?.extensions?.['code']).toBe('UNAUTHENTICATED');
		expect(h.sent).toEqual([]);
	});

	it('answers NOT_FOUND when authorize refuses, and issues nothing', async () => {
		const h = setup();
		const { as } = await owner(h);
		const done = await h.ask(
			ISSUE,
			{ s: 'elsewhere', e: 'grace@example.test' },
			as,
		);
		expect(done.status).toBe(404);
		expect(done.body.errors?.[0]?.extensions?.['code']).toBe('NOT_FOUND');
		expect(h.sent).toEqual([]);
	});

	it('answers a GraphQLError thrown by authorize as it is', async () => {
		const { GraphQLError } = await import('graphql');
		const h = setup({
			resolvers: {
				authorize: () => {
					throw new GraphQLError('step up', {
						extensions: { code: 'STEP_UP_REQUIRED', http: { status: 403 } },
					});
				},
			},
		});
		const { as } = await owner(h);
		const done = await h.ask(ISSUE, { s: SCOPE, e: 'grace@example.test' }, as);
		expect(done.status).toBe(403);
		expect(done.body.errors?.[0]?.extensions?.['code']).toBe(
			'STEP_UP_REQUIRED',
		);
	});

	it('refuses a user type other than inviterType with FORBIDDEN', async () => {
		const h = setup({ resolvers: { inviterType: 'staff' } });
		const { as } = await owner(h);
		const done = await h.ask(ISSUE, { s: SCOPE, e: 'grace@example.test' }, as);
		expect(done.body.errors?.[0]?.extensions?.['code']).toBe('FORBIDDEN');
	});

	it('answers INVITATION_INVALID with its field, and INVITATION_LIMIT with maxActive', async () => {
		const h = setup({ maxPending: 1 });
		const { as } = await owner(h);
		const bad = await h.ask(ISSUE, { s: SCOPE, e: 'not-an-address' }, as);
		expect(bad.status).toBe(400);
		expect(bad.body.errors?.[0]?.extensions).toMatchObject({
			code: 'INVITATION_INVALID',
			field: 'email',
		});
		await h.ask(ISSUE, { s: SCOPE, e: 'a@example.test' }, as);
		const full = await h.ask(ISSUE, { s: SCOPE, e: 'b@example.test' }, as);
		expect(full.status).toBe(409);
		expect(full.body.errors?.[0]?.extensions).toMatchObject({
			code: 'INVITATION_LIMIT',
			maxActive: 1,
		});
	});

	it('resends a new code through the hook; the old one no longer previews', async () => {
		const h = setup();
		const { as } = await owner(h);
		const { id, code } = await invited(h, 'grace@example.test', as);
		const again = await h.ask(RESEND, { s: SCOPE, i: id }, as);
		expect(again.headers.get('cache-control')).toBe('no-store');
		expect(again.body.data?.['resendInvitation'].code).toBeNull();
		expect(h.sent[1]).toMatchObject({ action: 'resend' });
		expect(h.sent[1]?.code).not.toBe(code);
		const old = await h.ask(PREVIEW, { c: code });
		expect(old.body.errors?.[0]?.extensions?.['code']).toBe(
			'INVITATION_INVALID',
		);
		const fresh = await h.ask(PREVIEW, { c: h.sent[1]?.code });
		expect(fresh.body.data?.['invitationPreview'].id).toBe(id);
	});

	it('revokes once; again is INVITATION_NOT_PENDING, and another scope id is NOT_FOUND', async () => {
		const h = setup();
		const { as } = await owner(h);
		const { id } = await invited(h, 'grace@example.test', as);
		const done = await h.ask(REVOKE, { s: SCOPE, i: id }, as);
		expect(done.body.data?.['revokeInvitation']).toMatchObject({
			id,
			status: 'revoked',
		});
		const twice = await h.ask(REVOKE, { s: SCOPE, i: id }, as);
		expect(twice.status).toBe(409);
		expect(twice.body.errors?.[0]?.extensions?.['code']).toBe(
			'INVITATION_NOT_PENDING',
		);
		const other = await h.ask(
			REVOKE,
			{ s: SCOPE, i: '01900000-0000-7000-8000-000000000000' },
			as,
		);
		expect(other.status).toBe(404);
		expect(other.body.errors?.[0]?.extensions?.['code']).toBe('NOT_FOUND');
	});

	it('leaves the invitation pending when sendInvitation throws, and resend can deliver it', async () => {
		let fail = true;
		const h = setup({
			resolvers: {
				sendInvitation: ({ action, invitation, code }) => {
					if (fail) throw new Error('smtp down');
					h.sent.push({ action, email: invitation.email, code });
				},
			},
		});
		const { as } = await owner(h);
		const done = await h.ask(ISSUE, { s: SCOPE, e: 'grace@example.test' }, as);
		expect(done.body.errors).toBeDefined();
		const listed = await h.ask(
			`{ invitations(scope: "${SCOPE}") { items { id status } } }`,
			undefined,
			as,
		);
		const item = listed.body.data?.['invitations']?.items[0];
		expect(item.status).toBe('pending');
		fail = false;
		await h.ask(RESEND, { s: SCOPE, i: item.id }, as);
		expect(h.sent).toHaveLength(1);
	});

	it('resolves for a context with a janus but no request', async () => {
		const h = setup();
		const { user } = await owner(h);
		const resolvers = invitationResolvers({
			auth: h.auth,
			authorize: () => true,
			answerCode: true,
		});
		const issue = resolvers.Mutation?.issueInvitation as unknown as (
			parent: unknown,
			args: { scope: string; email: string; name: string; role: string },
			ctx: unknown,
		) => Promise<{ code: string | null }>;
		const done = await issue(
			null,
			{
				scope: SCOPE,
				email: 'grace@example.test',
				name: 'Grace',
				role: 'member',
			},
			{ janus: { user: async () => user } },
		);
		expect(done.code).toEqual(expect.any(String));
	});
});
