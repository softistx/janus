/** What the second-factor resolver specs share: an instance with a TOTP, a Yoga over it, and the operations. */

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
import {
	janusSecondFactorTypeDefs,
	type SecondFactorResolversOptions,
	secondFactorChallengeOut,
	secondFactorResolvers,
	secondFactorViewerFields,
} from './index';

export const password = 'correct horse';
export const email = 'ada@example.test';

export interface SetupOptions {
	answerToken?: boolean;
	device?: boolean;
	freshWithin?: '10m';
	guard?: SecondFactorResolversOptions['guard'];
	sendStepUpCode?: SecondFactorResolversOptions['sendStepUpCode'];
}

export function setup(options: SetupOptions = {}) {
	const clock = fixedClock(Date.UTC(2026, 10, 6));
	const auth = janus({
		user: z.strictObject({ email: z.email(), name: z.string() }),
		password: { login: 'email' },
		store: createMemoryStores(),
		hasher: scryptHasher({ cost: 10 }),
		clock,
		...(options.device === true
			? {
					devices: {
						keys: [{ id: 'd1', key: Buffer.alloc(32, 2).toString('base64') }],
					},
				}
			: {}),
		secondFactor: {
			issuer: 'Clinic',
			keys: [{ id: 'k1', key: Buffer.alloc(32, 1).toString('base64') }],
		},
	});
	const typeDefs = /* GraphQL */ `
		type Query { hello: String! viewer: Viewer }
		type Mutation {
			signIn(email: String!, password: String!): SignInResult!
		}
		type Viewer { email: String! secondFactor: JanusSecondFactorStatus! sessionConfirmedUntil: String }
		extend type SecondFactorSignedIn { user: Viewer! }
		union SignInResult = SecondFactorSignedIn | JanusSecondFactorChallenge
	`;
	const resolverOptions = {
		auth,
		...(options.answerToken === true ? { answerToken: true } : {}),
		...(options.device === true ? { device: true as const } : {}),
		...(options.freshWithin === undefined
			? {}
			: { freshWithin: options.freshWithin }),
		...(options.guard === undefined ? {} : { guard: options.guard }),
		...(options.sendStepUpCode === undefined
			? {}
			: { sendStepUpCode: options.sendStepUpCode }),
	};
	const mine = secondFactorResolvers(resolverOptions as never);
	const resolvers = {
		// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
		Query: {
			...mine.Query,
			hello: () => 'hi',
			viewer: (
				_: unknown,
				__: unknown,
				ctx: { janus: { user(): Promise<unknown> } },
			) => ctx.janus.user(),
		},
		// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
		Mutation: {
			...mine.Mutation,
			signIn: async (_: unknown, args: { email: string; password: string }) => {
				const result = await auth.signIn(args);
				if (result.status === 'secondFactor') {
					return {
						__typename: 'JanusSecondFactorChallenge',
						...secondFactorChallengeOut(result),
					};
				}
				return {
					__typename: 'SecondFactorSignedIn',
					user: result.user,
					token: result.token,
					userId: result.user.id,
					expiresAt: result.session.expiresAt.toISOString(),
					newDevice: false,
					recoveryCodesLeft: null,
				};
			},
		},
		// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
		Viewer: secondFactorViewerFields(resolverOptions as never),
		// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
		SecondFactorSignedIn: { user: (r: { user: unknown }) => r.user },
	};
	const yoga = createYoga({
		schema: createSchema({
			typeDefs: [janusTypeDefs, janusSecondFactorTypeDefs, typeDefs],
			resolvers: resolvers as never,
		}),
		plugins: [useJanus({ auth, clock })],
		maskedErrors: { maskError: janusMaskError() },
		logging: false,
	});
	const ask = async (
		query: string,
		headers: Record<string, string> = {},
		variables?: Record<string, unknown>,
	) => {
		const response = await yoga.fetch('http://yoga.test/graphql', {
			method: 'POST',
			headers: { 'content-type': 'application/json', ...headers },
			body: JSON.stringify({ query, variables }),
		});
		return {
			status: response.status,
			cookies: response.headers.getSetCookie(),
			body: (await response.json()) as {
				// biome-ignore lint/suspicious/noExplicitAny: a spec reads whatever the query asked.
				data?: Record<string, any> | null;
				errors?: { message: string; extensions?: Record<string, unknown> }[];
			},
		};
	};
	return { auth, clock, ask };
}

export type Harness = ReturnType<typeof setup>;

export const ENROLL = `mutation { enrollSecondFactor { secret uri } }`;
export const ACTIVATE = `mutation($c: String!) { activateSecondFactor(code: $c) { recoveryCodes } }`;
export const REGENERATE = `mutation($c: String!) { regenerateRecoveryCodes(code: $c) { recoveryCodes } }`;
export const DISABLE = `mutation($c: String!) { disableSecondFactor(code: $c) }`;
export const STATUS = `{ secondFactor { enabled recoveryCodesLeft } }`;
export const SIGN_IN = `mutation($e: String!, $p: String!) { signIn(email: $e, password: $p) { __typename ... on JanusSecondFactorChallenge { challenge expiresAt methods passkeyOptions } ... on SecondFactorSignedIn { userId token } } }`;
export const CONFIRM = `mutation($c: String!, $k: String!) { confirmSecondFactor(challenge: $c, code: $k) { token userId expiresAt newDevice recoveryCodesLeft user { email } } }`;
export const RECOVER = `mutation($c: String!, $k: String!) { recoverSecondFactor(challenge: $c, recoveryCode: $k) { token userId recoveryCodesLeft } }`;
export const REQUEST_STEP_UP = `mutation { requestStepUp { via challenge expiresAt } }`;
export const CONFIRM_STEP_UP = `mutation($c: String!, $k: String!) { confirmStepUp(challenge: $c, code: $k) { confirmedAt confirmedUntil } }`;

export const cookieOf = (cookies: string[]) =>
	(cookies[0] ?? '').split(';')[0] ?? '';

export const codeAt = (h: Harness, secret: string) =>
	totpAt(secret, h.clock.now().getTime());

/** Ada, signed up and signed in: her cookie, with no second factor yet. */
export async function ada(h: Harness) {
	await h.auth.signUp({ email, name: 'Ada', password });
	const first = await h.auth.signIn({ email, password });
	if (first.status !== 'signedIn') throw new Error('expected a session');
	return {
		user: first.user,
		cookie: `${h.auth.cookie.name}=${first.token}`,
	};
}

/** Ada with an active factor: its secret and ten recovery codes. */
export async function adaWithTotp(h: Harness) {
	const signed = await ada(h);
	const { secret } = await h.auth.secondFactor.enroll(signed.user);
	const { recoveryCodes } = await h.auth.secondFactor.activate(
		signed.user,
		codeAt(h, secret),
	);
	return { ...signed, secret, recoveryCodes };
}
