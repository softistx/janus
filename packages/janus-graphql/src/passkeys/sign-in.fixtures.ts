/** What the first-factor passkey sign-in specs share: an instance with `firstFactor`, a Yoga over it, and a passkey registered through the core. */

import {
	createMemoryStores,
	fixedClock,
	janus,
	scryptHasher,
} from '@softistx/janus';
import { createSchema, createYoga } from 'graphql-yoga';
import { z } from 'zod';
import { janusMaskError } from '../errors';
import { useJanus } from '../plugin';
import { janusTypeDefs } from '../sdl';
import {
	janusPasskeySignInTypeDefs,
	janusPasskeyTypeDefs,
	passkeyResolvers,
} from './index';
import { fakeVerifier, password } from './resolvers.fixtures';

export const SIGN_IN_OPTIONS = `{ passkeySignInOptions { options challenge expiresAt } }`;
export const SIGN_IN = `mutation($c: String!, $a: String!) { passkeySignIn(challenge: $c, assertion: $a) { token userId expiresAt newDevice method user { email } } }`;

/** An instance for `email`, with a first-factor passkey configuration. */
export function instanceOf(clock = fixedClock(Date.UTC(2026, 10, 6))) {
	return instanceWith(clock, true);
}

/** The same, with or without a `secondFactor`. */
export function instanceWith(
	clock: ReturnType<typeof fixedClock>,
	withSecondFactor: boolean,
) {
	return janus({
		user: z.strictObject({ email: z.email(), name: z.string() }),
		password: { login: 'email' },
		store: createMemoryStores(),
		hasher: scryptHasher({ cost: 10 }),
		clock,
		devices: {
			keys: [{ id: 'd1', key: Buffer.alloc(32, 2).toString('base64') }],
		},
		...(withSecondFactor
			? {
					secondFactor: {
						issuer: 'Clinic',
						keys: [{ id: 'k1', key: Buffer.alloc(32, 1).toString('base64') }],
					},
				}
			: {}),
		passkeys: {
			rpId: 'example.test',
			rpName: 'Clinic',
			origins: ['https://app.example.test'],
			verifier: fakeVerifier(),
			firstFactor: true,
		},
	});
}

export type FirstFactorAuth = ReturnType<typeof instanceOf>;

/** What the browser answers for a discoverable credential: the id, the challenge, the user handle. */
export const assertionFor = (
	challenge: string,
	id: string,
	userId: string,
	extra: Record<string, unknown> = {},
) =>
	JSON.stringify({
		id,
		challenge,
		response: { userHandle: Buffer.from(userId, 'utf8').toString('base64url') },
		...extra,
	});

/** Ada, signed up with a verified e-mail, holding one first-factor passkey. */
export async function adaWithPasskey(
	auth: FirstFactorAuth,
	email = 'ada@example.test',
	credentialId = 'cred-1',
) {
	const created = await auth.signUp({ email, name: 'Ada', password });
	await auth.verifyEmail.confirm(
		(await auth.verifyEmail.send(created.user)).token,
	);
	const signed = await auth.signIn({ email, password });
	if (signed.status !== 'signedIn') throw new Error('expected a session');
	const current = await auth.authenticate(
		new Request('http://x.test', {
			headers: { authorization: `Bearer ${signed.token}` },
		}),
	);
	if (current === null) throw new Error('expected a session');
	const { challenge } = await auth.passkeys.registrationOptions(signed.user);
	await auth.passkeys.register(current, {
		challenge,
		response: { challenge, credentialId },
		name: 'Laptop',
	});
	return { user: signed.user, credentialId };
}

/** A Yoga that serves `resolvers` over `auth` (an instance, or a function of the context). */
export function yogaOf(
	// biome-ignore lint/suspicious/noExplicitAny: the options are typed by the spec that passes them.
	options: any,
	// biome-ignore lint/suspicious/noExplicitAny: useJanus takes the same source.
	authForPlugin: any,
	extraContext: (request: Request) => Record<string, unknown> = () => ({}),
) {
	const typeDefs = /* GraphQL */ `
		type Query { hello: String! }
		type Mutation { noop: Boolean }
		extend type PasskeySignedIn { user: Viewer! }
		type Viewer { email: String! }
	`;
	const resolvers = {
		...passkeyResolvers(options),
		// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
		PasskeySignedIn: { user: (r: { user: { email: string } }) => r.user },
	};
	const yoga = createYoga({
		schema: createSchema({
			typeDefs: [
				janusTypeDefs,
				janusPasskeyTypeDefs,
				janusPasskeySignInTypeDefs,
				typeDefs,
			],
			resolvers: resolvers as never,
		}),
		plugins: [useJanus({ auth: authForPlugin })],
		context: ({ request }) => extraContext(request),
		maskedErrors: { maskError: janusMaskError() },
		logging: false,
	});
	return async (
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
			body: (await response.json()) as {
				// biome-ignore lint/suspicious/noExplicitAny: a spec reads whatever the query asked.
				data?: Record<string, any> | null;
				errors?: { message: string; extensions?: Record<string, unknown> }[];
			},
		};
	};
}
