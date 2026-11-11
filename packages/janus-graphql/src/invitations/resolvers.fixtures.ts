/** What the invitation resolver specs share: an instance, an owner, a Yoga over them, and the queries. */

import {
	createMemoryInvitations,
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
	type InvitationAction,
	type InvitationResolversOptions,
	invitationResolvers,
	janusInvitationTypeDefs,
} from './index';

export const password = 'correct horse';
export const OWNER = 'owner@example.test';
export const SCOPE = 'acme';

export interface Sent {
	readonly action: 'issue' | 'resend';
	readonly email: string;
	readonly code: string;
}

/** `janus({ secondFactor })` / `janus({ devices })`, or nothing; typed as nothing so the plain instance keeps its plain types. */
function extras(options: { secondFactor?: boolean; device?: boolean }) {
	return {
		...(options.secondFactor === true
			? {
					secondFactor: {
						issuer: 'Org',
						keys: [{ id: 'k1', key: Buffer.alloc(32, 1).toString('base64') }],
					},
				}
			: {}),
		...(options.device === true
			? {
					devices: {
						keys: [{ id: 'd1', key: Buffer.alloc(32, 2).toString('base64') }],
					},
				}
			: {}),
	} as Record<never, never>;
}

export interface SetupOptions {
	secondFactor?: boolean;
	device?: boolean;
	maxPending?: number;
	/** Merged over the resolvers' options; `sendInvitation` is the `sent` capture unless it is overridden. */
	resolvers?: Partial<
		Omit<InvitationResolversOptions, 'auth' | 'inviterType'>
	> & {
		/** Any string: a JavaScript caller's inviterType, past the type check. */
		readonly inviterType?: string;
	};
}

/** The options `setup` gives `invitationResolvers()` beside `auth` and `authorize`: the `sent` capture, then the spec's overrides. */
function resolverOptionsOf(options: SetupOptions, sent: Sent[]) {
	const { inviterType, ...overrides } = options.resolvers ?? {};
	return {
		sendInvitation: ({
			action,
			invitation,
			code,
		}: {
			action: 'issue' | 'resend';
			invitation: { email: string };
			code: string;
		}) => {
			sent.push({ action, email: invitation.email, code });
		},
		...overrides,
		// A JavaScript caller's inviterType, past the type check.
		...(inviterType === undefined
			? {}
			: { inviterType: inviterType as 'user' }),
	};
}

export function setup(options: SetupOptions = {}) {
	const clock = fixedClock(Date.UTC(2026, 10, 10));
	const sent: Sent[] = [];
	const asked: InvitationAction[] = [];
	const accepted: { invitationId: string; userId: string }[] = [];
	const auth = janus({
		user: z.strictObject({ email: z.email(), name: z.string() }),
		password: { login: 'email' },
		store: createMemoryStores(),
		hasher: scryptHasher({ cost: 10 }),
		clock,
		...extras(options),
		invitations: {
			store: createMemoryInvitations(),
			create: (invitation) => ({
				email: invitation.email,
				name: invitation.name,
			}),
			onAccepted: ({ invitation, user }) => {
				accepted.push({ invitationId: invitation.id, userId: user.id });
			},
			...(options.maxPending === undefined
				? {}
				: { maxPending: options.maxPending }),
		},
	});
	const typeDefs = /* GraphQL */ `
		type Query { hello: String! }
		type Mutation { noop: Boolean }
		extend type InvitationSignedIn { user: Viewer! }
		type Viewer { email: String! }
	`;
	const resolvers = {
		...invitationResolvers({
			auth,
			authorize: (action, { scope }) => {
				asked.push(action);
				return scope === SCOPE;
			},
			...resolverOptionsOf(options, sent),
		}),
		// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
		InvitationSignedIn: { user: (r: { user: { email: string } }) => r.user },
	};
	const yoga = createYoga({
		schema: createSchema({
			typeDefs: [janusTypeDefs, janusInvitationTypeDefs, typeDefs],
			resolvers: resolvers as never,
		}),
		plugins: [useJanus({ auth, clock })],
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
			cookies: response.headers.getSetCookie(),
			headers: response.headers,
			body: (await response.json()) as {
				// biome-ignore lint/suspicious/noExplicitAny: a spec reads whatever the query asked.
				data?: Record<string, any> | null;
				errors?: { message: string; extensions?: Record<string, unknown> }[];
			},
		};
	};
	return { auth, clock, sent, asked, accepted, ask, yoga };
}

export type Harness = ReturnType<typeof setup>;

/** The owner: signed up, with the bearer header that signs their requests in. */
export async function owner(h: Harness) {
	const { token, user } = await h.auth.signUp({
		email: OWNER,
		name: 'Olive',
		password,
	});
	return { user, as: { authorization: `Bearer ${token}` } };
}

export const ISSUE = `mutation($s: String!, $e: String!) { issueInvitation(scope: $s, email: $e, name: "Grace", role: "member", locale: "fr") {
	code invitation { id scope email name role locale status invitedBy createdAt expiresAt acceptedBy revokedAt }
} }`;
export const RESEND = `mutation($s: String!, $i: ID!) { resendInvitation(scope: $s, id: $i) { code invitation { id status expiresAt resentBy } } }`;
export const REVOKE = `mutation($s: String!, $i: ID!) { revokeInvitation(scope: $s, id: $i) { id status revokedAt revokedBy resentBy } }`;
export const LIST = `query($s: String!, $st: String, $l: Int, $a: String) { invitations(scope: $s, status: $st, limit: $l, after: $a) { items { id email status } nextCursor } }`;
export const PREVIEW = `query($c: String!) { invitationPreview(code: $c) { id scope email name role locale type expiresAt needsPassword } }`;
export const ACCEPT = `mutation($c: String!, $p: String) { acceptInvitation(code: $c, password: $p) {
	__typename
	... on InvitationSignedIn { token userId expiresAt newDevice invitationId scope role user { email } }
	... on InvitationSecondFactor { challenge expiresAt methods passkeyOptions invitationId scope }
	... on InvitationSignIn { invitationId scope email }
} }`;

/** Issues an invitation for `email` into `acme` as the owner and answers the code the hook was given. */
export async function invited(
	h: Harness,
	email: string,
	as: Record<string, string>,
) {
	const done = await h.ask(ISSUE, { s: SCOPE, e: email }, as);
	const last = h.sent.at(-1);
	if (last === undefined) throw new Error('nothing was sent');
	return {
		id: done.body.data?.['issueInvitation'].invitation.id as string,
		code: last.code,
	};
}

export const cookieOf = (cookies: string[]) =>
	(cookies[0] ?? '').split(';')[0] ?? '';
