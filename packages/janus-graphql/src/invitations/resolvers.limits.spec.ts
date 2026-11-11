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

	it('takes a code of exactly 43 characters on preview and accept', async () => {
		const h = setup();
		const exact = 'x'.repeat(43);
		for (const query of [PREVIEW, ACCEPT]) {
			const done = await h.ask(query, { c: exact });
			expect(done.body.errors?.[0]?.extensions?.['code']).toBe(
				'INVITATION_INVALID',
			);
		}
	});

	it('still answers a wrong short code as the core does', async () => {
		const h = setup();
		const done = await h.ask(PREVIEW, { c: 'nope' });
		expect(done.body.errors?.[0]?.extensions?.['code']).toBe(
			'INVITATION_INVALID',
		);
	});

	// Issue arguments shared with the core: INVITATION_LIMITS must equal
	// SCOPE_MAX, ROLE_MAX, NAME_MAX, EMAIL_MAX, LOCALE_MAX and REF_MAX of
	// packages/janus/src/auth/invitations/input.ts. The at-max case goes through
	// the real core (it must accept), so a core maximum that drops under ours
	// fails here; the over-max case is this layer's refusal.
	const atMax = (field: string, max: number): Record<string, string> => ({
		...(field === 'email'
			? {
					e: `${'a'.repeat(64)}@${'b'.repeat(63)}.${'c'.repeat(63)}.${'d'.repeat(254 - 64 - 1 - 63 - 1 - 63 - 1)}`,
				}
			: { [Var[field] as string]: 'x'.repeat(max) }),
	});
	const Var: Record<string, string> = {
		scope: 's',
		name: 'n',
		role: 'r',
		locale: 'l',
		ref: 'f',
	};
	const Fields: [string, number][] = [
		['scope', 512],
		['email', 254],
		['name', 100],
		['role', 100],
		['ref', 100],
		['locale', 35],
	];
	const base = { s: SCOPE, e: 'grace@example.test', n: 'Grace', r: 'member' };

	it.each(Fields)(
		'takes a %s of exactly %d characters on issue',
		async (field, max) => {
			const h = setup();
			const { as } = await owner(h);
			const args: Record<string, string> = { ...base, ...atMax(field, max) };
			expect(
				args[field === 'email' ? 'e' : (Var[field] as string)]?.length,
			).toBe(max);
			const done = await h.ask(ISSUE_WITH, args, as);
			const code = done.body.errors?.[0]?.extensions?.['code'];
			if (field === 'scope') {
				// authorize refuses an unknown scope: the argument passed this layer.
				expect(code).toBe('NOT_FOUND');
				expect(h.asked.length).toBeGreaterThan(0);
			} else {
				expect(done.body.errors).toBeUndefined();
			}
		},
	);

	it.each(Fields)(
		'refuses a %s over %d characters on issue, before authorize',
		async (field, max) => {
			const h = setup();
			const { as } = await owner(h);
			h.asked.length = 0;
			const sentBefore = h.sent.length;
			const over =
				field === 'email'
					? { e: `${'x'.repeat(max - 11)}@example.test` }
					: { [Var[field] as string]: 'x'.repeat(max + 1) };
			const done = await h.ask(ISSUE_WITH, { ...base, ...over }, as);
			refusedAs(done, field);
			expect(h.asked).toHaveLength(0);
			expect(h.sent).toHaveLength(sentBefore);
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
