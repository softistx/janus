import { describe, expect, it } from 'bun:test';
import {
	createMemoryStores,
	fixedClock,
	janus,
	scryptHasher,
} from '@softistx/janus';
import { createSchema, createYoga } from 'graphql-yoga';
import { z } from 'zod';
import { totpAt } from '../../test/totp';
import { janusMaskError } from '../errors';
import { useJanus } from '../plugin';
import { janusTypeDefs } from '../sdl';
import { janusSecondFactorTypeDefs, secondFactorResolvers } from './index';
import { ACTIVATE, askOf, CONFIRM, ENROLL, STATUS } from './resolvers.fixtures';

const email = 'ada@example.test';

/** A passwordless type, whose identifier is an e-mail, with a second factor. */
function passwordless() {
	const clock = fixedClock(Date.UTC(2026, 10, 6));
	const auth = janus({
		user: z.strictObject({ email: z.email(), name: z.string() }),
		store: createMemoryStores(),
		hasher: scryptHasher({ cost: 10 }),
		clock,
		secondFactor: {
			issuer: 'Clinic',
			keys: [{ id: 'k1', key: Buffer.alloc(32, 1).toString('base64') }],
		},
	});
	const yoga = createYoga({
		schema: createSchema({
			typeDefs: [
				janusTypeDefs,
				janusSecondFactorTypeDefs,
				'type Query { hello: String } type Mutation { noop: String }',
			],
			resolvers: { ...secondFactorResolvers({ auth, freshWithin: '10m' }) },
		}),
		plugins: [useJanus({ auth, clock })],
		maskedErrors: { maskError: janusMaskError() },
		logging: false,
	});
	return { auth, clock, ask: askOf(yoga) };
}

describe('secondFactorResolvers on a passwordless type', () => {
	it('enrolls, activates, and answers the challenge of a sign-in code', async () => {
		const h = passwordless();
		await h.auth.create({ email, name: 'Ada' });
		const code = async () => {
			const issued = await h.auth.signInCode.request(email);
			if (issued === null) throw new Error('expected a code');
			return h.auth.signInCode.confirm(issued.challenge, issued.code);
		};
		const first = await code();
		if (first.status !== 'signedIn') throw new Error('expected a session');
		const cookie = `${h.auth.cookie.name}=${first.token}`;

		const enrolled = await h.ask(ENROLL, { cookie });
		const { secret, uri } = enrolled.body.data?.['enrollSecondFactor'] ?? {};
		expect(uri).toStartWith('otpauth://totp/Clinic:');
		const now = () => h.clock.now().getTime();
		await h.ask(ACTIVATE, { cookie }, { c: totpAt(secret, now()) });
		expect(
			(await h.ask(STATUS, { cookie })).body.data?.['secondFactor'],
		).toEqual({ enabled: true, recoveryCodesLeft: 10 });

		h.clock.advance(30_000);
		const asked = await code();
		if (asked.status !== 'secondFactor')
			throw new Error('expected a challenge');
		const confirmed = await h.ask(
			CONFIRM.replace(' user { email }', ''),
			{},
			{ c: asked.challenge, k: totpAt(secret, now()) },
		);
		expect(confirmed.body.errors).toBeUndefined();
		expect(confirmed.body.data?.['confirmSecondFactor'].userId).toBe(
			first.user.id,
		);
	});
});
