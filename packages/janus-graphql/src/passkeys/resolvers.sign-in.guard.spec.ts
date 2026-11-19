import { describe, expect, it } from 'bun:test';
import { GraphQLError } from 'graphql';
import { passkeyResolvers } from './index';
import {
	adaWithPasskey,
	assertionFor,
	instanceOf,
	SIGN_IN,
	SIGN_IN_OPTIONS,
	yogaOf,
} from './sign-in.fixtures';

async function attempt(
	signInGuard: (user: { readonly id: string }, ctx: unknown) => void,
) {
	const auth = instanceOf();
	const { user } = await adaWithPasskey(auth);
	const before = (await auth.sessions.list(user)).length;
	const ask = yogaOf({ auth, firstFactor: true, signInGuard }, auth);
	const options = await ask(SIGN_IN_OPTIONS);
	const challenge: string =
		options.body.data?.['passkeySignInOptions']?.challenge;
	if (challenge === undefined) throw new Error('expected sign-in options');
	const done = await ask(
		SIGN_IN,
		{},
		{ c: challenge, a: assertionFor(challenge, 'cred-1', user.id) },
	);
	return { auth, user, done, before };
}

describe('passkeyResolvers({ firstFactor: true, signInGuard })', () => {
	it('runs with the verified user and the context, then signs in', async () => {
		let seen: { id: string; hasRequest: boolean } | undefined;
		const { user, done } = await attempt((who, ctx) => {
			seen = {
				id: who.id,
				hasRequest: (ctx as { request?: unknown }).request instanceof Request,
			};
		});

		expect(seen).toEqual({ id: user.id, hasRequest: true });
		expect(done.body.errors).toBeUndefined();
		expect(done.cookies[0]).toContain('=');
	});

	it('refuses before the session and its cookie exist, answering the thrown GraphQLError as it is', async () => {
		const { auth, user, done, before } = await attempt(() => {
			throw new GraphQLError('Use SSO', {
				extensions: { code: 'SSO_REQUIRED' },
			});
		});

		expect(done.body.errors?.[0]?.extensions?.['code']).toBe('SSO_REQUIRED');
		expect(done.cookies).toEqual([]);
		expect((await auth.sessions.list(user)).length).toBe(before);
	});

	it('sets no cookie at all for a refused user, the device cookie included', async () => {
		const auth = instanceOf();
		const { user } = await adaWithPasskey(auth);
		const ask = yogaOf(
			{
				auth,
				firstFactor: true,
				device: true,
				signInGuard: () => {
					throw new GraphQLError('Use SSO', {
						extensions: { code: 'SSO_REQUIRED' },
					});
				},
			},
			auth,
		);
		const options = await ask(SIGN_IN_OPTIONS);
		const challenge: string =
			options.body.data?.['passkeySignInOptions']?.challenge;
		const done = await ask(
			SIGN_IN,
			{},
			{ c: challenge, a: assertionFor(challenge, 'cred-1', user.id) },
		);

		expect(done.body.errors?.[0]?.extensions?.['code']).toBe('SSO_REQUIRED');
		expect(done.cookies).toEqual([]);
	});

	it('is a TypeError at wiring when it is not a function or firstFactor is off', () => {
		const auth = instanceOf();
		expect(() =>
			passkeyResolvers({
				auth,
				firstFactor: true,
				signInGuard: 'no' as never,
			}),
		).toThrow(TypeError);
		expect(() =>
			passkeyResolvers({ auth, signInGuard: () => undefined }),
		).toThrow(/firstFactor/);
	});
});
