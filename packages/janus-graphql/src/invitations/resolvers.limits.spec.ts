import { describe, expect, it } from 'bun:test';
import {
	ACCEPT,
	invited,
	owner,
	PREVIEW,
	password,
	SCOPE,
	setup,
} from './resolvers.fixtures';

const ISSUE_WITH = `mutation($s: String!, $e: String!, $n: String!, $r: String!, $l: String, $f: String) {
	issueInvitation(scope: $s, email: $e, name: $n, role: $r, locale: $l, ref: $f) { invitation { id } }
}`;

/** What a refused argument answers: BAD_USER_INPUT, 400, `field` named. */
function refusedAs(
	done: Awaited<ReturnType<ReturnType<typeof setup>['ask']>>,
	field: string,
) {
	expect(done.status).toBe(400);
	expect(done.body.errors?.[0]?.extensions?.['code']).toBe('BAD_USER_INPUT');
	expect(done.body.errors?.[0]?.extensions?.['field']).toBe(field);
	expect(done.body.errors?.[0]?.message).not.toContain('xxxxxxxxxx');
}

describe('invitationResolvers: bounded string arguments', () => {
	it('refuses a password over 1024 characters before the code is spent', async () => {
		const h = setup();
		const { as } = await owner(h);
		const { code } = await invited(h, 'grace@example.test', as);

		refusedAs(
			await h.ask(ACCEPT, { c: code, p: 'x'.repeat(1025) }),
			'password',
		);

		// The code was not spent: the same code accepts with a sane password.
		const ok = await h.ask(ACCEPT, { c: code, p: password });
		expect(ok.body.errors).toBeUndefined();
		expect(ok.body.data?.['acceptInvitation'].__typename).toBe(
			'InvitationSignedIn',
		);
	});

	it('takes a password of exactly 1024 characters', async () => {
		const h = setup();
		const { as } = await owner(h);
		const { code } = await invited(h, 'grace@example.test', as);
		const done = await h.ask(ACCEPT, { c: code, p: 'x'.repeat(1024) });
		expect(done.body.errors).toBeUndefined();
	});

	it('refuses a code longer than the 43 characters it has, on preview and accept', async () => {
		const h = setup();
		const long = 'x'.repeat(44);
		refusedAs(await h.ask(PREVIEW, { c: long }), 'code');
		refusedAs(await h.ask(ACCEPT, { c: long }), 'code');
	});

	it('still answers a wrong short code as the core does', async () => {
		const h = setup();
		const done = await h.ask(PREVIEW, { c: 'nope' });
		expect(done.body.errors?.[0]?.extensions?.['code']).toBe(
			'INVITATION_INVALID',
		);
	});

	it.each([
		['name', { n: 'x'.repeat(101) }],
		['email', { e: `${'x'.repeat(250)}@example.test` }],
		['role', { r: 'x'.repeat(101) }],
		['scope', { s: 'x'.repeat(513) }],
		['locale', { l: 'x'.repeat(36) }],
		['ref', { f: 'x'.repeat(101) }],
	])(
		'refuses a %s over its maximum on issue, before authorize',
		async (field, over) => {
			const h = setup();
			const { as } = await owner(h);
			h.asked.length = 0;
			const done = await h.ask(
				ISSUE_WITH,
				{
					s: SCOPE,
					e: 'grace@example.test',
					n: 'Grace',
					r: 'member',
					...over,
				},
				as,
			);
			refusedAs(done, field);
			expect(h.asked).toHaveLength(0);
			expect(h.sent).toHaveLength(0);
		},
	);

	it('measures name and email once trimmed, as the core does', async () => {
		const h = setup();
		const { as } = await owner(h);
		const done = await h.ask(
			ISSUE_WITH,
			{
				s: SCOPE,
				e: `  grace@example.test${' '.repeat(300)}`,
				n: ` ${'x'.repeat(100)} `,
				r: 'member',
			},
			as,
		);
		expect(done.body.errors).toBeUndefined();
	});
});
