/** What the API key resolver specs share: an instance with keys, two users, a Yoga over them, and the operations. */

import {
	createMemoryApiKeys,
	createMemoryStores,
	fixedClock,
	janus,
	StoreFailure,
	scryptHasher,
} from '@softistx/janus';
import { createSchema, createYoga } from 'graphql-yoga';
import { z } from 'zod';
import { janusMaskError } from '../errors';
import { useJanus } from '../plugin';
import { janusTypeDefs } from '../sdl';
import {
	type ApiKeysAuthorize,
	type ApiKeysResolversOptions,
	apiKeysResolvers,
	apiKeysTypeDefs,
} from './index';

export const password = 'correct horse';
export const WORKSPACE = 'w1';

export interface Asked {
	readonly hook: 'create' | 'list' | 'revoke';
	readonly subject: Record<string, unknown>;
}

export interface SetupOptions {
	/** Bind keys: `bound` maps a `boundTo` to a workspace, `w1` and `w2` only. On by default. */
	readonly binds?: boolean;
	/** Merged over the allow-all hooks, which record what they were asked. */
	readonly authorize?: Partial<ApiKeysAuthorize>;
	readonly resolvers?: Partial<Omit<ApiKeysResolversOptions, 'auth'>>;
	/** Let a request signed by a key in (`useJanus({ apiKey: true })`). */
	readonly apiKey?: boolean | 'service';
}

/** The key store, which throws `StoreFailure` on every call while `outage.keys` is set. */
function keyStore(outage: { keys: boolean }, calls: string[]) {
	const store = createMemoryApiKeys();
	return new Proxy(store, {
		get(target, name, receiver) {
			const value = Reflect.get(target, name, receiver);
			if (typeof value !== 'function') return value;
			return (...args: unknown[]) => {
				calls.push(String(name));
				if (outage.keys) throw new StoreFailure('connection refused');
				return value.apply(target, args);
			};
		},
	});
}

const typeDefs = /* GraphQL */ `
	type Query { hello: String! }
	type Mutation { noop: Boolean }
`;

export function setup(options: SetupOptions = {}) {
	const clock = fixedClock(Date.UTC(2026, 10, 13));
	const asked: Asked[] = [];
	const outage = { keys: false };
	/** The names of the key store methods called, in order. */
	const calls: string[] = [];
	const auth = janus({
		user: z.strictObject({ email: z.email(), name: z.string() }),
		password: { login: 'email' },
		store: createMemoryStores(),
		hasher: scryptHasher({ cost: 10 }),
		clock,
		apiKeys: {
			store: keyStore(outage, calls),
			prefix: 'sl_',
			lifetimes: ['30d', '90d', '365d'],
			maxActive: 3,
			service: { authorize: () => true },
		},
	});
	const record = (hook: Asked['hook']) => (subject: object) => {
		asked.push({ hook, subject: subject as Record<string, unknown> });
		return true;
	};
	const authorize: ApiKeysAuthorize = {
		create: record('create'),
		list: record('list'),
		revoke: record('revoke'),
		...options.authorize,
	};
	const resolvers = apiKeysResolvers({
		auth,
		lifetimes: { days: [30, 90, 365], default: 90 },
		authorize,
		...(options.binds === false
			? {}
			: {
					bound: (id: string | null) =>
						id === 'w1' || id === 'w2' ? { type: 'workspace', id } : null,
				}),
		...options.resolvers,
	});
	const yoga = createYoga({
		schema: createSchema({
			typeDefs: [janusTypeDefs, apiKeysTypeDefs, typeDefs],
			resolvers: resolvers as never,
		}),
		plugins: [
			useJanus({
				auth,
				clock,
				...(options.apiKey === undefined || options.apiKey === false
					? {}
					: { apiKey: options.apiKey }),
			}),
		],
		maskedErrors: { maskError: janusMaskError() },
		logging: false,
	});
	const ask = async (
		query: string,
		variables?: Record<string, unknown>,
		headers: Record<string, string> = {},
	) => {
		const response = await yoga.fetch('http://yoga.test/graphql', {
			method: 'POST',
			headers: { 'content-type': 'application/json', ...headers },
			body: JSON.stringify({ query, variables }),
		});
		return {
			status: response.status,
			headers: response.headers,
			body: (await response.json()) as {
				// biome-ignore lint/suspicious/noExplicitAny: a spec reads whatever the query asked.
				data?: Record<string, any> | null;
				errors?: { message: string; extensions?: Record<string, unknown> }[];
			},
		};
	};
	return { auth, clock, asked, ask, outage, calls };
}

export type Harness = ReturnType<typeof setup>;

/** A user signed up, e-mail proved, signed in just now (a fresh session), with the bearer header of their requests. */
export async function signedUp(h: Harness, email: string) {
	const { token, user } = await h.auth.signUp({
		email,
		name: email.split('@')[0] ?? 'x',
		password,
	});
	const proof = await h.auth.verifyEmail.send(user);
	await h.auth.verifyEmail.confirm(proof.token);
	return { user, as: { authorization: `Bearer ${token}` } };
}

export const KEY =
	'id userId name prefix scopes bound { type id } status createdAt expiresAt lastUsedAt revokedAt';

export const CREATE = `mutation($n: String!, $d: Int, $s: [String!], $b: ID) {
	createApiKey(name: $n, lifetimeDays: $d, scopes: $s, boundTo: $b) { secret apiKey { ${KEY} } }
}`;
export const MINE = `query($b: ID, $l: Int, $a: String) { apiKeys(boundTo: $b, limit: $l, after: $a) { items { ${KEY} } nextCursor } }`;
export const BOUND = `query($b: ID, $l: Int, $a: String) { boundApiKeys(boundTo: $b, limit: $l, after: $a) { items { ${KEY} } nextCursor } }`;
export const REVOKE = `mutation($i: ID!, $b: ID) { revokeApiKey(id: $i, boundTo: $b) { ${KEY} } }`;
export const LIFETIMES = '{ apiKeyLifetimes { days default } }';

/** Creates a key through the schema and answers its id and secret. */
export async function created(
	h: Harness,
	as: Record<string, string>,
	variables: Record<string, unknown> = { n: 'CLI', b: WORKSPACE },
) {
	const done = await h.ask(CREATE, variables, as);
	const out = done.body.data?.['createApiKey'];
	if (out == null) throw new Error(JSON.stringify(done.body.errors));
	return { id: out.apiKey.id as string, secret: out.secret as string };
}

export const codeOf = (body: {
	errors?: { extensions?: Record<string, unknown> }[];
}) => body.errors?.[0]?.extensions?.['code'];

/** A service key of `workspace`, made straight on the instance (the schema never makes one): its id. */
export async function serviceKeyMade(h: Harness, as: Record<string, string>) {
	const current = await h.auth.authenticate(as);
	if (current === null) throw new Error('expected a session');
	const made = await h.auth.apiKeys.createService(current, {
		name: 'Mailer',
		owner: { type: 'workspace', id: WORKSPACE },
		scopes: ['mail:send'],
		lifetime: '30d',
	});
	return made;
}

/** The id of a service key made as {@link serviceKeyMade} does. */
export async function serviceKey(h: Harness, as: Record<string, string>) {
	return (await serviceKeyMade(h, as)).apiKey.id;
}
