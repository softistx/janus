import { describe, expect, it } from 'bun:test';
import { GraphQLError } from 'graphql';
import { secondFactorResolvers } from './index';
import {
	adaWithTotp,
	CONFIRM,
	codeOf,
	email,
	instance,
	password,
	RECOVER,
	SIGN_IN,
	setup,
} from './resolvers.fixtures';

const refuse = () => {
	throw new GraphQLError('Account disabled', {
		extensions: { code: 'ACCOUNT_DISABLED' },
	});
};

async function challengeOf(h: ReturnType<typeof setup>) {
	const first = await h.ask(SIGN_IN, {}, { e: email, p: password });
	return first.body.data?.['signIn'].challenge as string;
}

describe('secondFactorResolvers({ signInGuard })', () => {
	it('runs on confirm and recover with the verified user and the context, then signs in', async () => {
		const seen: { id: string; hasRequest: boolean }[] = [];
		const h = setup({
			signInGuard: (user, ctx) => {
				seen.push({
					id: user.id,
					hasRequest: (ctx as { request?: unknown }).request instanceof Request,
				});
			},
		});
		const { secret, recoveryCodes } = await adaWithTotp(h);
		h.clock.advance(30_000);
		const confirmed = await h.ask(
			CONFIRM,
			{},
			{ c: await challengeOf(h), k: codeOf(h, secret) },
		);
		const recovered = await h.ask(
			RECOVER,
			{},
			{ c: await challengeOf(h), k: recoveryCodes[0] as string },
		);

		const userId = confirmed.body.data?.['confirmSecondFactor'].userId;
		expect(seen).toEqual([
			{ id: userId, hasRequest: true },
			{ id: userId, hasRequest: true },
		]);
		expect(confirmed.cookies[0]).toContain('=');
		expect(recovered.cookies[0]).toContain('=');
	});

	it('does not run for a wrong code', async () => {
		let called = false;
		const h = setup({
			signInGuard: () => {
				called = true;
			},
		});
		await adaWithTotp(h);
		const out = await h.ask(
			CONFIRM,
			{},
			{ c: await challengeOf(h), k: '000000' },
		);

		expect(out.body.errors?.[0]?.extensions?.['code']).toBe('CODE_INVALID');
		expect(called).toBe(false);
	});

	for (const name of ['confirmSecondFactor', 'recoverSecondFactor'] as const) {
		it(`refuses ${name} with no session, no cookie and no device-trust cookie`, async () => {
			const h = setup({ device: true, signInGuard: refuse });
			const { secret, recoveryCodes, user } = await adaWithTotp(h);
			h.clock.advance(30_000);
			const before = (await h.auth.sessions.list(user)).length;
			const challenge = await challengeOf(h);
			const out =
				name === 'confirmSecondFactor'
					? await h.ask(CONFIRM, {}, { c: challenge, k: codeOf(h, secret) })
					: await h.ask(
							RECOVER,
							{},
							{ c: challenge, k: recoveryCodes[0] as string },
						);

			expect(out.body.errors?.[0]?.extensions?.['code']).toBe(
				'ACCOUNT_DISABLED',
			);
			expect(out.body.data?.[name]).toBeFalsy();
			expect(out.cookies).toEqual([]);
			expect((await h.auth.sessions.list(user)).length).toBe(before);
		});
	}

	it('is a TypeError at wiring when it is not a function', () => {
		const { auth } = instance();
		expect(() =>
			secondFactorResolvers({ auth, signInGuard: 'no' as never }),
		).toThrow(TypeError);
	});
});
