/** What the second-factor resolver specs share: the instance, the client, and a Yoga over them. */

import {
	createMemoryApiKeys,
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

export function instance(options: { device?: boolean } = {}) {
	const clock = fixedClock(Date.UTC(2026, 10, 6));
	const auth = janus({
		user: z.strictObject({ email: z.email(), name: z.string() }),
		password: { login: 'email' },
		store: createMemoryStores(),
		hasher: scryptHasher({ cost: 10 }),
		clock,
		apiKeys: {
			store: createMemoryApiKeys(),
			prefix: 'sl_',
			lifetimes: ['30d'],
			maxActive: 1,
		},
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
	return { auth, clock };
}

export type Instance = ReturnType<typeof instance>;

export const ENROLL = `mutation { enrollSecondFactor { secret uri } }`;
export const ACTIVATE = `mutation($c: String!) { activateSecondFactor(code: $c) { recoveryCodes } }`;
export const REGENERATE = `mutation($c: String!) { regenerateRecoveryCodes(code: $c) { recoveryCodes } }`;
export const DISABLE = `mutation($c: String!) { disableSecondFactor(code: $c) }`;
export const STATUS = `{ secondFactor { enabled recoveryCodesLeft } }`;
export const SIGN_IN = `mutation($e: String!, $p: String!) { signIn(email: $e, password: $p) { __typename ... on JanusSecondFactorChallenge { challenge expiresAt methods passkeyOptions } ... on SecondFactorSignedIn { userId token } } }`;
export const CONFIRM = `mutation($c: String!, $k: String!) { confirmSecondFactor(challenge: $c, code: $k) { token userId expiresAt newDevice recoveryCodesLeft method user { email } } }`;
export const RECOVER = `mutation($c: String!, $k: String!) { recoverSecondFactor(challenge: $c, recoveryCode: $k) { token userId recoveryCodesLeft method } }`;
export const REQUEST_STEP_UP = `mutation { requestStepUp { via challenge expiresAt } }`;
export const CONFIRM_STEP_UP = `mutation($c: String!, $k: String!) { confirmStepUp(challenge: $c, code: $k) { confirmedAt confirmedUntil } }`;

export interface Answer {
	status: number;
	cookies: string[];
	headers: Headers;
	body: {
		// biome-ignore lint/suspicious/noExplicitAny: a spec reads whatever the query asked.
		data?: Record<string, any> | null;
		errors?: { message: string; extensions?: Record<string, unknown> }[];
	};
}

export type Ask = (
	query: string,
	headers?: Record<string, string>,
	variables?: Record<string, unknown>,
) => Promise<Answer>;

export function askOf(yoga: {
	fetch(url: string, init: RequestInit): Promise<Response> | Response;
}): Ask {
	return async (query, headers = {}, variables) => {
		const response = await yoga.fetch('http://yoga.test/graphql', {
			method: 'POST',
			headers: { 'content-type': 'application/json', ...headers },
			body: JSON.stringify({ query, variables }),
		});
		return {
			status: response.status,
			cookies: response.headers.getSetCookie(),
			headers: response.headers,
			body: await response.json(),
		};
	};
}

export const codeOf = (h: Instance, secret: string) =>
	totpAt(secret, h.clock.now().getTime());

/** Ada, signed up and signed in: her cookie, with no second factor yet. */
export async function ada(h: Instance) {
	const created = await h.auth.signUp({ email, name: 'Ada', password });
	// A second factor needs a proved e-mail.
	await h.auth.verifyEmail.confirm(
		(await h.auth.verifyEmail.send(created.user)).token,
	);
	const first = await h.auth.signIn({ email, password });
	if (first.status !== 'signedIn') throw new Error('expected a session');
	return {
		user: first.user,
		token: first.token,
		cookie: `${h.auth.cookie.name}=${first.token}`,
	};
}

/** Ada with an active factor: its secret and ten recovery codes. */
export async function adaWithTotp(h: Instance) {
	const signed = await ada(h);
	const { secret } = await h.auth.secondFactor.enroll(signed.user);
	const { recoveryCodes } = await h.auth.secondFactor.activate(
		signed.user,
		codeOf(h, secret),
	);
	return { ...signed, secret, recoveryCodes };
}

/** An API key of Ada's, as a bearer header. */
export async function keyOf(
	h: Instance,
	signed: { user: { id: string }; token: string },
) {
	const proof = await h.auth.verifyEmail.send(signed.user);
	await h.auth.verifyEmail.confirm(proof.token);
	const current = await h.auth.authenticate({
		authorization: `Bearer ${signed.token}`,
	});
	if (current === null) throw new Error('expected a session');
	const key = await h.auth.apiKeys.create(current, {
		name: 'CI',
		lifetime: '30d',
	});
	return { authorization: `Bearer ${key.token}` };
}

export const cookieOf = (cookies: string[]) =>
	(cookies[0] ?? '').split(';')[0] ?? '';

export interface Policy {
	answerToken?: boolean;
	device?: boolean;
	freshWithin?: '10m';
	guard?: SecondFactorResolversOptions['guard'];
	signInGuard?: SecondFactorResolversOptions['signInGuard'];
	sendStepUpCode?: SecondFactorResolversOptions['sendStepUpCode'];
}

const typeDefs = /* GraphQL */ `
	type Query { hello: String! viewer: Viewer }
	type Mutation {
		signIn(email: String!, password: String!): SignInResult!
	}
	type Viewer { email: String! secondFactor: JanusSecondFactorStatus! sessionConfirmedUntil: String }
	extend type SecondFactorSignedIn { user: Viewer! }
	union SignInResult = SecondFactorSignedIn | JanusSecondFactorChallenge
`;

export function yogaOf({ auth, clock }: Instance, policy: Policy) {
	const options = {
		auth,
		...(policy.answerToken === true ? { answerToken: true } : {}),
		...(policy.device === true ? { device: true as const } : {}),
		...(policy.freshWithin === undefined
			? {}
			: { freshWithin: policy.freshWithin }),
		...(policy.guard === undefined ? {} : { guard: policy.guard }),
		...(policy.signInGuard === undefined
			? {}
			: { signInGuard: policy.signInGuard }),
		...(policy.sendStepUpCode === undefined
			? {}
			: { sendStepUpCode: policy.sendStepUpCode }),
	};
	const mine = secondFactorResolvers(options);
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
			signIn: async (
				_: unknown,
				args: { email: string; password: string },
				ctx: { request: Request },
			) => {
				const result = await auth.signIn(args);
				if (result.status === 'secondFactor') {
					return {
						__typename: 'JanusSecondFactorChallenge',
						...secondFactorChallengeOut(result, ctx.request),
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
		Viewer: secondFactorViewerFields(options),
		// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
		SecondFactorSignedIn: { user: (r: { user: unknown }) => r.user },
	};
	return createYoga({
		schema: createSchema({
			typeDefs: [janusTypeDefs, janusSecondFactorTypeDefs, typeDefs],
			resolvers,
		}),
		plugins: [useJanus({ auth, clock, apiKey: true })],
		maskedErrors: { maskError: janusMaskError() },
		logging: false,
	});
}

export function setup(policy: Policy & { device?: boolean } = {}) {
	const made = instance(policy.device === true ? { device: true } : {});
	return { ...made, ask: askOf(yogaOf(made, policy)) };
}

export type Harness = ReturnType<typeof setup>;
