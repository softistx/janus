/**
 * The GraphQL specs' setup: the flow's `setup()` behind a Yoga server wired
 * as the README shows, answered in process by `yoga.fetch`. Specs only.
 */

import { janusMaskError, useJanus } from '@softistx/janus-graphql';
import { createSchema, createYoga } from 'graphql-yoga';
import { ada, query, setup } from '../../test/flow';
import type { OAuthServerOptions } from '../server/options';
import { type OAuthResolversOptions, oauthResolvers } from './resolvers';
import { oauthAdminTypeDefs, oauthTypeDefs } from './sdl';

const appTypeDefs =
	'type Query { ping: String } type Mutation { noop: String }';

export type Env = ReturnType<typeof setup>;
type Options = Omit<OAuthResolversOptions, 'oauth'>;

export async function graphqlSetup(
	options: Options = {},
	{
		defaultMasking = false,
		server = {},
	}: {
		defaultMasking?: boolean;
		server?: Partial<OAuthServerOptions>;
	} = {},
) {
	const env = setup(server);
	await env.ready;
	const yoga = createYoga({
		schema: createSchema({
			typeDefs: [
				appTypeDefs,
				oauthTypeDefs,
				...(options.admin === undefined ? [] : [oauthAdminTypeDefs]),
			],
			resolvers: oauthResolvers({ oauth: env.oauth, ...options }) as never,
		}),
		plugins: [useJanus({ auth: env.auth, clock: env.clock })],
		// Yoga's own masking, as an application that wires no `janusMaskError()` has.
		maskedErrors: defaultMasking ? true : { maskError: janusMaskError() },
		logging: false,
	});
	return { ...env, yoga };
}

/** A user signed up with a session token, and the signed-in session that goes with it. */
export async function signedIn(env: Env, email = ada.email) {
	const user = await env.auth.create({ ...ada, email });
	const { token } = await env.auth.signInProven(user.id);
	return { user, token };
}

/** A pending request for the example client. */
export async function pendingRequest(env: Env): Promise<string> {
	return (await env.oauth.authorize(query())).requestId;
}

export interface Body {
	readonly data?: Record<string, unknown> | null;
	readonly errors?: readonly {
		readonly message: string;
		readonly extensions?: Record<string, unknown>;
	}[];
}

export async function ask(
	yoga: Awaited<ReturnType<typeof graphqlSetup>>['yoga'],
	document: string,
	token?: string,
	variables?: Record<string, unknown>,
): Promise<{ status: number; body: Body }> {
	const response = await yoga.fetch('http://yoga.test/graphql', {
		method: 'POST',
		headers: {
			'content-type': 'application/json',
			...(token === undefined ? {} : { authorization: `Bearer ${token}` }),
		},
		body: JSON.stringify({ query: document, variables }),
	});
	return { status: response.status, body: (await response.json()) as Body };
}

export function codes(body: Body): unknown[] {
	return (body.errors ?? []).map((error) => error.extensions?.['code']);
}
