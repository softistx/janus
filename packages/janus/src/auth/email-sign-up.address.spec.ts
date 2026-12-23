import { describe, expect, it } from 'bun:test';
import { z } from 'zod';
import { hasher, password } from '../../test/auth';
import { rejection } from '../../test/rejection';
import { fixedClock } from '../time/clock';
import { ada, asked, kinds, session, tokenIds } from './email-sign-up.fixtures';
import { janus } from './janus';
import { createMemoryStores } from './port/memory';
import type { JanusStores } from './port/types';

// A schema that takes any string, so only the core's own check stands.
const anything = z.strictObject({ email: z.string() });

function app(
	schema: z.ZodType<{ email: string }, { email: string }> = anything,
	store: JanusStores = createMemoryStores(),
) {
	return janus({
		user: schema,
		password: { login: 'email' },
		signInCode: { signUp: true },
		magicLink: { signUp: true },
		store,
		hasher,
		clock: fixedClock(Date.UTC(2026, 11, 23)),
	});
}

// Each would be counted on its own by the mail limit, and reach one inbox.
const disguised = [
	'a0<victim@corp.test>',
	'<victim@corp.test>',
	'a,victim@corp.test',
	'a;victim@corp.test',
	'(1)victim@corp.test',
	'group:victim@corp.test',
	'"victim"@corp.test',
	'victim@[corp.test]',
	'vic\\tim@corp.test',
	'vic tim@corp.test',
	'x\r\nBcc:victim@corp.test',
	'vic\u0001tim@corp.test',
	'vic\u0000tim@corp.test',
	'vic\u00adtim@corp.test',
	'vic\u200btim@corp.test',
	'victim@ｃｏｒｐ.test',
	'victim@corp。test',
	'victim@corp.test.',
	'victim@corp..test',
	'victim@.corp.test',
	'victim@corp.test@evil.test',
	'@corp.test',
	'victim@',
	'victim',
	`${'v'.repeat(246)}@corp.test`,
];

/** The mail limit's counters are tokens too: only codes and links are asked about. */
const codesAndLinks = (ids: readonly string[]) =>
	ids.filter((id) => !id.startsWith('secondFactor:'));

for (const [name, flow] of kinds) {
	describe(`${name} with signUp: the address`, () => {
		it('sends nothing, and holds no token, for a string a mailer reads otherwise', async () => {
			const { store, ids } = tokenIds();
			const auth = app(anything, store);
			const member = { member: auth } as never;

			const sent: string[] = [];
			for (const address of disguised) {
				if ((await flow(member, address)) !== null) sent.push(address);
			}

			expect(sent).toEqual([]);
			expect(codesAndLinks(ids)).toEqual([]);
		});

		it('mails, holds and creates one spelling of the address', async () => {
			const auth = app();
			const member = { member: auth } as never;
			// U+212A, the Kelvin sign, lowercases to `k`.
			const issued = await asked(flow, member, '  \u212Aim@Example.test ');
			const { user } = session(await issued.confirm());

			expect(issued.email).toBe('kim@example.test');
			expect(user).toMatchObject({ email: issued.email });
		});

		it("sends nothing for an address the type's schema refuses, and still sends a holder theirs", async () => {
			const { store, ids } = tokenIds();
			const clinic = z.strictObject({ email: z.email() });
			const closed = z.strictObject({
				email: z.email().refine((value) => value.endsWith('@clinic.test')),
			});
			await app(clinic, store).signUp({ email: ada, password });
			const member = { member: app(closed, store) } as never;

			expect(await flow(member, 'free@example.test')).toBeNull();
			expect(codesAndLinks(ids)).toEqual([]);
			expect(await flow(member, ada)).not.toBeNull();
		});

		it('sends nothing for a type whose schema needs more than the e-mail', async () => {
			const { store, ids } = tokenIds();
			const auth = janus({
				users: {
					member: {
						schema: z.object({ email: z.email(), name: z.string() }),
						// @ts-expect-error — the schema needs a name the e-mail alone cannot give
						signInCode: { signUp: true },
						// @ts-expect-error — the schema needs a name the e-mail alone cannot give
						magicLink: { signUp: true },
					},
				},
				store,
			});

			expect(await flow(auth as never, ada)).toBeNull();
			expect(codesAndLinks(ids)).toEqual([]);
		});
	});
}

describe('sign-up by e-mail: attempts in a burst', () => {
	it('never answers the keyed hash of the address as a user id', async () => {
		const auth = app();
		const issued = await auth.signInCode.request(ada);
		if (issued === null) throw new Error('expected a code');
		const wrong = issued.code === '000000' ? '111111' : '000000';

		const refusals = await Promise.all(
			Array.from({ length: 12 }, () =>
				rejection(auth.signInCode.confirm(issued.challenge, wrong)),
			),
		);

		for (const refusal of refusals) {
			if ((refusal as { code: string }).code === 'CODE_INVALID') {
				expect(refusal).toMatchObject({ userId: '' });
			}
		}
		expect(refusals).toContainEqual(
			expect.objectContaining({ code: 'CODE_INVALID', attemptsLeft: 0 }),
		);
	});
});
