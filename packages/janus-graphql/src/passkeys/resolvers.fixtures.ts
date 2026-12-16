/** What the passkey resolver specs share: a fake verifier, an instance with a TOTP and passkeys, a Yoga over it, and the operations. */

import {
	createMemoryStores,
	fixedClock,
	janus,
	type PasskeyVerifier,
	scryptHasher,
} from '@softistx/janus';
import { createSchema, createYoga } from 'graphql-yoga';
import { z } from 'zod';
import { totpAt } from '../../test/totp';
import { janusMaskError } from '../errors';
import { useJanus } from '../plugin';
import { janusTypeDefs } from '../sdl';
import { janusPasskeyTypeDefs, passkeyResolvers } from './index';

export const password = 'correct horse';
export const email = 'ada@example.test';

/**
 * A verifier that needs no browser: a registration is `{ challenge,
 * credentialId }`, an assertion `{ id, challenge, counter? }`; `refuse`
 * makes either not verify.
 */
export function fakeVerifier(): PasskeyVerifier {
	return {
		async registrationOptions(input) {
			return { challenge: input.challenge, rpId: input.rp.rpId };
		},
		async verifyRegistration({ response, expectedChallenge }) {
			const given = response as {
				challenge?: string;
				credentialId?: string;
			} | null;
			if (typeof given?.credentialId !== 'string') {
				return { ok: false, reason: 'malformed' };
			}
			if (given.challenge !== expectedChallenge) {
				return { ok: false, reason: 'challenge' };
			}
			return {
				ok: true,
				credentialId: given.credentialId,
				publicKey: `key-of-${given.credentialId}`,
				counter: 0,
				transports: ['internal'],
				aaguid: '00000000-0000-0000-0000-000000000000',
				backupEligible: true,
				backedUp: false,
			};
		},
		async authenticationOptions(input) {
			return {
				challenge: input.challenge,
				rpId: input.rp.rpId,
				allowCredentials: input.allow.map((one) => one.credentialId),
			};
		},
		async verifyAuthentication({ response, expectedChallenge, credential }) {
			const given = response as {
				id?: string;
				challenge?: string;
				counter?: number;
			} | null;
			if (
				given?.id !== credential.credentialId ||
				given.challenge !== expectedChallenge
			) {
				return { ok: false, reason: 'challenge' };
			}
			return {
				ok: true,
				credentialId: given.id,
				counter: given.counter ?? credential.counter + 1,
				backedUp: false,
				userVerified: true,
			};
		},
	};
}

export function setup(
	options: {
		answerToken?: boolean;
		device?: boolean;
		signInGuard?: (user: { readonly id: string }, ctx: unknown) => void;
	} = {},
) {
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
		passkeys: {
			rpId: 'example.test',
			rpName: 'Clinic',
			origins: ['https://app.example.test'],
			verifier: fakeVerifier(),
		},
	});
	const typeDefs = /* GraphQL */ `
		type Query { hello: String! }
		type Mutation { noop: Boolean }
		extend type PasskeySignedIn { user: Viewer! }
		type Viewer { email: String! }
	`;
	const resolvers = {
		...passkeyResolvers({
			auth,
			...(options.answerToken === true ? { answerToken: true } : {}),
			...(options.device === true ? { device: true as const } : {}),
			...(options.signInGuard === undefined
				? {}
				: { signInGuard: options.signInGuard as never }),
		}),
		// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
		PasskeySignedIn: { user: (r: { user: { email: string } }) => r.user },
	};
	const yoga = createYoga({
		schema: createSchema({
			typeDefs: [janusTypeDefs, janusPasskeyTypeDefs, typeDefs],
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
	return { auth, clock, ask };
}

export type Harness = ReturnType<typeof setup>;

export const OPTIONS = `{ passkeyRegistrationOptions { options challenge expiresAt } }`;
export const REGISTER = `mutation($c: String!, $r: String!, $n: String!) { registerPasskey(challenge: $c, response: $r, name: $n) { credentialId name transports backupEligible backedUp createdAt lastUsedAt } }`;
export const LIST = `{ passkeys { credentialId name lastUsedAt } }`;
export const CONFIRM = `mutation($c: String!, $a: String!) { confirmSecondFactorPasskey(challenge: $c, assertion: $a) { token userId expiresAt newDevice method user { email } } }`;

export const cookieOf = (cookies: string[]) =>
	(cookies[0] ?? '').split(';')[0] ?? '';

/** Ada, signed up, with an active TOTP, signed in: the cookie of that session. */
export async function adaWithTotp(h: Harness) {
	await h.auth.signUp({ email, name: 'Ada', password });
	const first = await h.auth.signIn({ email, password });
	if (first.status !== 'signedIn') throw new Error('expected a session');
	// A second factor needs a proved e-mail.
	await h.auth.verifyEmail.confirm(
		(await h.auth.verifyEmail.send(first.user)).token,
	);
	const { secret } = await h.auth.secondFactor.enroll(first.user);
	await h.auth.secondFactor.activate(
		first.user,
		totpAt(secret, h.clock.now().getTime()),
	);
	return {
		user: first.user,
		secret,
		cookie: `${h.auth.cookie.name}=${first.token}`,
	};
}

/** Registers `credentialId` for the session whose cookie is given, through the schema. */
export async function register(
	h: Harness,
	cookie: string,
	credentialId = 'cred-1',
	name = 'Laptop',
) {
	const options = await h.ask(OPTIONS, { cookie });
	const { challenge } = options.body.data?.['passkeyRegistrationOptions'] ?? {};
	return h.ask(
		REGISTER,
		{ cookie },
		{ c: challenge, r: JSON.stringify({ challenge, credentialId }), n: name },
	);
}
