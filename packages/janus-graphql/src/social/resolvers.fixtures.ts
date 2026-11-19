/** What the social resolver specs share: a fake provider, an instance and a Yoga over it, and the queries. */

import {
	createMemoryStores,
	fixedClock,
	janus,
	type SocialIdentity,
	type SocialProvider,
	scryptHasher,
} from '@softistx/janus';
import { createSchema, createYoga } from 'graphql-yoga';
import { z } from 'zod';
import { totpAt } from '../../test/totp';
import { janusMaskError } from '../errors';
import { useJanus } from '../plugin';
import { janusTypeDefs } from '../sdl';
import { janusSocialTypeDefs, socialResolvers } from './index';

export const ada: SocialIdentity = {
	accountId: 'google-ada-4242',
	email: 'ada@example.test',
	emailVerified: true,
	name: 'Ada Lovelace',
};

/** A provider that does no HTTP: the identity (or error) a callback's `code` is traded for. */
export function fakeGoogle() {
	const answers = new Map<string, SocialIdentity | Error>();
	const provider: SocialProvider = {
		async authorizationUrl({ state }) {
			return new URL(`https://google.test/authorize?state=${state}`);
		},
		async exchange({ callback, state }) {
			if (callback.get('state') !== state) throw new Error('state mismatch');
			const answer = answers.get(callback.get('code') ?? '');
			if (answer === undefined) throw new Error('invalid_grant');
			if (answer instanceof Error) throw answer;
			return answer;
		},
	};
	return { provider, answers };
}

/** `janus({ secondFactor })`, or nothing; typed as nothing so the plain instance keeps its plain sign-in result. */
function secondFactorConfig(on: boolean) {
	return on
		? {
				secondFactor: {
					issuer: 'Clinic',
					keys: [{ id: 'k1', key: Buffer.alloc(32, 1).toString('base64') }],
				},
			}
		: {};
}

export function setup(
	options: {
		secondFactor?: boolean;
		answerToken?: boolean;
		/** `social.unverifiedHolder: 'replace'`. */
		replace?: boolean;
	} = {},
) {
	const clock = fixedClock(Date.UTC(2026, 10, 4));
	const google = fakeGoogle();
	const auth = janus({
		user: z.strictObject({ email: z.email(), name: z.string() }),
		password: { login: 'email' },
		store: createMemoryStores(),
		hasher: scryptHasher({ cost: 10 }),
		clock,
		...(secondFactorConfig(options.secondFactor === true) as Record<
			never,
			never
		>),
		social: {
			providers: { google: google.provider },
			signUp: (profile) => ({
				email: profile.email ?? '',
				name: profile.name ?? 'Unnamed',
			}),
			...(options.replace === true
				? { unverifiedHolder: 'replace' as const }
				: {}),
		},
	});
	const typeDefs = /* GraphQL */ `
		type Query { hello: String! }
		type Mutation { noop: Boolean }
		extend type SocialSignedIn { user: Viewer! }
		type Viewer { email: String! }
	`;
	const resolvers = {
		...socialResolvers({
			auth,
			...(options.answerToken === true ? { answerToken: true } : {}),
		}),
		// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
		SocialSignedIn: { user: (r: { user: { email: string } }) => r.user },
	};
	const yoga = createYoga({
		schema: createSchema({
			typeDefs: [janusTypeDefs, janusSocialTypeDefs, typeDefs],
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
			headers: response.headers,
			text: await response.clone().text(),
			body: (await response.json()) as {
				// biome-ignore lint/suspicious/noExplicitAny: a spec reads whatever the query asked.
				data?: Record<string, any> | null;
				errors?: { message: string; extensions?: Record<string, unknown> }[];
			},
		};
	};
	return { auth, clock, google, ask };
}

export const START = `mutation($p: String!, $r: String) { socialSignInStart(provider: $p, returnTo: $r) { url flow expiresAt } }`;
export const COMPLETE = `mutation($u: String!, $f: String!) { socialSignInComplete(callbackUrl: $u, flow: $f) {
	__typename
	... on SocialSignedIn { token userId created linked replaced newDevice returnTo user { email } }
	... on SocialSecondFactor { challenge expiresAt methods passkeyOptions returnTo }
	... on SocialLinked { returnTo link { provider accountId email linkedAt } }
} }`;
export const LINK = `mutation { linkSocial(provider: "google", returnTo: "/settings") { url flow expiresAt } }`;

export type Harness = ReturnType<typeof setup>;

/** Starts, has Google answer `identity`, and builds the callback URL the browser brings back. */
export async function callback(
	h: Harness,
	identity: SocialIdentity,
	returnTo?: string,
) {
	const started = await h.ask(START, {}, { p: 'google', r: returnTo ?? null });
	const start = started.body.data?.['socialSignInStart'];
	h.google.answers.set('c1', identity);
	const state = new URL(start.url).searchParams.get('state');
	return {
		flow: start.flow as string,
		url: `https://app.test/cb?code=c1&state=${state}`,
	};
}

export const cookieOf = (cookies: string[]) =>
	(cookies[0] ?? '').split(';')[0] ?? '';

/** A user who signed up with a password: a session token that is fresh now. */
export async function signedUpWithPassword(h: Harness) {
	const { token } = await h.auth.signUp({
		email: 'grace@example.test',
		name: 'Grace',
		password: 'correct horse',
	});
	return { session: token };
}

/**
 * Gives `user` an active second factor. `setup({ secondFactor: true })` wires
 * it, but its type is the plain one, so the call goes through a cast.
 */
export async function activateSecondFactor(
	h: Harness,
	user: { readonly id: string },
): Promise<void> {
	const factor = (
		h.auth as unknown as {
			secondFactor: {
				enroll(user: unknown): Promise<{ secret: string }>;
				activate(user: unknown, code: string): Promise<unknown>;
			};
		}
	).secondFactor;
	const { secret } = await factor.enroll(user);
	await factor.activate(user, totpAt(secret, h.clock.now().getTime()));
}
