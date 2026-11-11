import { describe, expect, it } from 'bun:test';
import { GraphQLError } from 'graphql';
import {
	ISSUE,
	invited,
	LIST,
	owner,
	RESEND,
	REVOKE,
	SCOPE,
	setup,
} from './resolvers.fixtures';

/** A harness whose `authorize` records every subject it is asked about. */
function recording() {
	const seen: {
		action: string;
		subject: {
			input?: unknown;
			invitation?: unknown;
			page?: unknown;
		};
	}[] = [];
	const h = setup({
		resolvers: {
			authorize: (action, subject) => {
				seen.push({ action, subject });
				return subject.scope === SCOPE;
			},
		},
	});
	return { h, seen };
}

describe('invitationResolvers: what authorize receives', () => {
	it('issue: the issue input', async () => {
		const { h, seen } = recording();
		const { as } = await owner(h);
		await h.ask(ISSUE, { s: SCOPE, e: 'grace@example.test' }, as);
		const [call] = seen.filter((c) => c.action === 'issue');
		expect(call?.subject.input).toEqual({
			scope: SCOPE,
			email: 'grace@example.test',
			name: 'Grace',
			role: 'member',
			locale: 'fr',
		});
		expect(call?.subject.invitation).toBeUndefined();
	});

	it('resend and revoke: the stored invitation, read before authorizing', async () => {
		const { h, seen } = recording();
		const { as } = await owner(h);
		const { id } = await invited(h, 'grace@example.test', as);
		seen.length = 0;
		await h.ask(RESEND, { s: SCOPE, i: id }, as);
		await h.ask(REVOKE, { s: SCOPE, i: id }, as);
		expect(seen.map((c) => c.action)).toEqual(['resend', 'revoke']);
		for (const { subject } of seen) {
			expect(subject.invitation).toMatchObject({
				id,
				email: 'grace@example.test',
				scope: SCOPE,
				status: 'pending',
			});
			expect(subject.input).toBeUndefined();
		}
	});

	it('an unknown id is NOT_FOUND and authorize is still asked, without an invitation', async () => {
		const { h, seen } = recording();
		const { as } = await owner(h);
		seen.length = 0;
		const unknown = '01900000-0000-7000-8000-000000000000';
		for (const query of [RESEND, REVOKE]) {
			const done = await h.ask(query, { s: SCOPE, i: unknown }, as);
			expect(done.status).toBe(404);
			expect(done.body.errors?.[0]?.extensions?.['code']).toBe('NOT_FOUND');
		}
		expect(seen.map((c) => c.action)).toEqual(['resend', 'revoke']);
		for (const { subject } of seen) expect(subject.invitation).toBeUndefined();
	});

	it('an unknown id is NOT_FOUND even when authorize allows it or throws', async () => {
		const unknown = '01900000-0000-7000-8000-000000000000';
		for (const authorize of [
			() => true,
			(): boolean => {
				throw new Error('reads subject.invitation.email');
			},
		]) {
			const h = setup({ resolvers: { authorize } });
			const { as } = await owner(h);
			for (const query of [RESEND, REVOKE]) {
				const done = await h.ask(query, { s: SCOPE, i: unknown }, as);
				expect(done.status).toBe(404);
				expect(done.body.errors?.[0]?.extensions?.['code']).toBe('NOT_FOUND');
			}
		}
	});

	it('an unauthorized caller gets the same answer for a known and an unknown id', async () => {
		let allowed = true;
		const h = setup({ resolvers: { authorize: () => allowed } });
		const { as } = await owner(h);
		const { id } = await invited(h, 'grace@example.test', as);
		allowed = false;
		for (const query of [RESEND, REVOKE]) {
			const a = await h.ask(query, { s: SCOPE, i: id }, as);
			const b = await h.ask(
				query,
				{ s: SCOPE, i: '01900000-0000-7000-8000-000000000000' },
				as,
			);
			expect(a.status).toBe(b.status);
			expect(a.body).toEqual(b.body);
			expect(a.body.errors?.[0]?.extensions?.['code']).toBe('NOT_FOUND');
		}
	});

	it('a GraphQLError from authorize is answered alike for a known and an unknown id', async () => {
		let stepUp = false;
		const h = setup({
			resolvers: {
				authorize: () => {
					if (stepUp) {
						throw new GraphQLError('step up', {
							extensions: { code: 'STEP_UP_REQUIRED' },
						});
					}
					return true;
				},
			},
		});
		const { as } = await owner(h);
		const { id } = await invited(h, 'heidi@example.test', as);
		stepUp = true;
		for (const query of [RESEND, REVOKE]) {
			const a = await h.ask(query, { s: SCOPE, i: id }, as);
			const b = await h.ask(
				query,
				{ s: SCOPE, i: '01900000-0000-7000-8000-000000000000' },
				as,
			);
			expect(a.body).toEqual(b.body);
			expect(a.body.errors?.[0]?.extensions?.['code']).toBe('STEP_UP_REQUIRED');
		}
	});

	it('an id of another scope is NOT_FOUND on resend and revoke', async () => {
		const { h, seen } = recording();
		const { as } = await owner(h);
		const { id } = await invited(h, 'grace@example.test', as);
		seen.length = 0;
		for (const query of [RESEND, REVOKE]) {
			const done = await h.ask(query, { s: 'elsewhere', i: id }, as);
			expect(done.status).toBe(404);
			expect(done.body.errors?.[0]?.extensions?.['code']).toBe('NOT_FOUND');
		}
		for (const { subject } of seen) expect(subject.invitation).toBeUndefined();
	});

	it('anonymously, a known and an unknown id both answer UNAUTHENTICATED', async () => {
		const { h } = recording();
		const { as } = await owner(h);
		const { id } = await invited(h, 'grace@example.test', as);
		for (const i of [id, '01900000-0000-7000-8000-000000000000']) {
			const done = await h.ask(REVOKE, { s: SCOPE, i });
			expect(done.body.errors?.[0]?.extensions?.['code']).toBe(
				'UNAUTHENTICATED',
			);
		}
	});

	it('resend and revoke record the signed-in user as resentBy and revokedBy', async () => {
		const h = setup();
		const { as, user } = await owner(h);
		const { id } = await invited(h, 'grace@example.test', as);
		const resent = await h.ask(RESEND, { s: SCOPE, i: id }, as);
		expect(resent.body.data?.['resendInvitation']?.invitation?.resentBy).toBe(
			user.id,
		);
		const revoked = await h.ask(REVOKE, { s: SCOPE, i: id }, as);
		expect(revoked.body.data?.['revokeInvitation']).toMatchObject({
			status: 'revoked',
			revokedBy: user.id,
			resentBy: user.id,
		});
	});

	it('a refusal on a real invitation is the same NOT_FOUND', async () => {
		const h = setup({
			resolvers: { authorize: (action) => action !== 'revoke' },
		});
		const { as } = await owner(h);
		const { id } = await invited(h, 'grace@example.test', as);
		const done = await h.ask(REVOKE, { s: SCOPE, i: id }, as);
		expect(done.status).toBe(404);
		expect(done.body.errors?.[0]?.extensions?.['code']).toBe('NOT_FOUND');
	});

	it('finds an invitation past the first page of the scope', async () => {
		const { h, seen } = recording();
		const { as } = await owner(h);
		let last = '';
		for (let n = 0; n < 101; n++) {
			h.clock.advance(1000);
			last = (await invited(h, `u${n}@example.test`, as)).id;
		}
		seen.length = 0;
		await h.ask(REVOKE, { s: SCOPE, i: last }, as);
		expect(seen[0]?.subject.invitation).toMatchObject({ id: last });
	});

	it('list: the list arguments', async () => {
		const { h, seen } = recording();
		const { as } = await owner(h);
		seen.length = 0;
		await h.ask(LIST, { s: SCOPE, st: 'pending', l: 5, a: null }, as);
		expect(seen[0]?.action).toBe('list');
		expect(seen[0]?.subject.page).toEqual({ status: 'pending', limit: 5 });
	});
});
