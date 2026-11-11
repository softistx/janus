import { describe, expect, it } from 'bun:test';
import { janusMaskError, useJanus } from '@softistx/janus-graphql';
import { createSchema, createYoga } from 'graphql-yoga';
import { query, resource, setup } from '../../test/flow';
import { createOAuthServer } from '../server/create';
import { createMemoryOAuthStore } from '../store/memory';
import { type Body, codes, signedIn } from './graphql.fixtures';
import { type OAuthGraphQLContext, oauthResolvers } from './resolvers';
import { oauthTypeDefs } from './sdl';

const document =
	'query ($id: ID!) { oauthRequest(id: $id) { id } connectedApps { id } }';

async function wire() {
	const env = setup();
	await env.ready;
	const other = createOAuthServer({
		auth: env.auth,
		store: createMemoryOAuthStore(),
		issuer: 'https://other.example.test',
		resources: { [resource]: { scopes: ['read', 'write'] } },
		clock: env.clock,
	});
	const picked: string[] = [];
	const yoga = createYoga({
		schema: createSchema({
			typeDefs: [
				'type Query { ping: String } type Mutation { noop: String }',
				oauthTypeDefs,
			],
			resolvers: oauthResolvers({
				oauth: async (ctx: OAuthGraphQLContext & { request: Request }) => {
					const name = ctx.request.headers.get('x-issuer') ?? '';
					picked.push(name);
					await Promise.resolve();
					if (name === 'broken') throw new Error('directory down');
					return name === 'other' ? other : env.oauth;
				},
			}) as never,
		}),
		plugins: [useJanus({ auth: env.auth, clock: env.clock })],
		maskedErrors: { maskError: janusMaskError() },
		logging: false,
	});
	const ask = async (issuer: string, token: string, id: string) => {
		const response = await yoga.fetch('http://yoga.test/graphql', {
			method: 'POST',
			headers: {
				'content-type': 'application/json',
				authorization: `Bearer ${token}`,
				'x-issuer': issuer,
			},
			body: JSON.stringify({ query: document, variables: { id } }),
		});
		return (await response.json()) as Body;
	};
	return { env, ask, picked };
}

describe('oauthResolvers with a function', () => {
	it('picks the server of each request: a request of one issuer is not found on another', async () => {
		const { env, ask } = await wire();
		const { token } = await signedIn(env);
		const { requestId } = await env.oauth.authorize(query());

		const mine = await ask('main', token, requestId);
		expect(mine.data?.['oauthRequest']).toEqual({ id: requestId });

		const theirs = await ask('other', token, requestId);
		expect(codes(theirs)).toContain('NOT_FOUND');
	});

	it('rejects the field when the function fails, and is not called for an anonymous viewer', async () => {
		const { env, ask, picked } = await wire();
		const { token } = await signedIn(env);
		const broken = await ask('broken', token, 'x');
		expect(broken.errors?.length).toBeGreaterThan(0);
		picked.length = 0;
		const anonymous = await ask('main', 'not-a-session', 'x');
		expect(codes(anonymous)).toContain('UNAUTHENTICATED');
		expect(picked).toEqual([]);
	});
});
