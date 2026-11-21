import { describe, expect, expectTypeOf, it } from 'bun:test';
import type { GraphQLResolveInfo } from 'graphql';
import { graphqlSetup } from './graphql.fixtures';
import {
	type OAuthDecisionView,
	type OAuthGraphQLContext,
	oauthResolvers,
} from './resolvers';

interface AppContext extends OAuthGraphQLContext {
	readonly tenant: string;
}

describe('oauthResolvers types', () => {
	it('types every resolver as a GraphQL resolver a host can wrap without a cast', async () => {
		const env = await graphqlSetup();
		const resolvers = oauthResolvers<AppContext>({ oauth: env.oauth });
		const approve = resolvers.Mutation.approveOAuthRequest;

		expectTypeOf(approve).parameters.toEqualTypeOf<
			[
				unknown,
				{
					readonly id: string;
					readonly scopes?: readonly string[] | null | undefined;
					readonly authorizationDetails?: string | null | undefined;
					readonly bound?:
						| { readonly type: string; readonly id: string }
						| null
						| undefined;
				},
				AppContext,
				GraphQLResolveInfo,
			]
		>();
		expectTypeOf(approve).returns.resolves.toEqualTypeOf<OAuthDecisionView>();
		expectTypeOf<OAuthDecisionView['redirectTo']>().toEqualTypeOf<string>();

		// A host wrapper: typed arguments in, a typed result out, no cast.
		const wrapped = async (
			...args: Parameters<typeof approve>
		): Promise<string> => {
			const decision = await approve(...args);
			return decision.redirectTo;
		};
		expectTypeOf(wrapped).returns.resolves.toBeString();

		expectTypeOf(resolvers.Query.oauthRequest).returns.resolves.toHaveProperty(
			'redirectHost',
		);
		expectTypeOf(
			resolvers.Mutation.revokeConnectedApp,
		).returns.resolves.toBeBoolean();
		const info = {} as GraphQLResolveInfo;
		const ctx = {} as AppContext;
		const badArgs = { id: 1 };
		// @ts-expect-error `id` is a string
		void (() => approve(undefined, badArgs, ctx, info));
		// @ts-expect-error the context is the host's, not a bare object
		void (() => approve(undefined, { id: 'x' }, {}, info));
		expect(resolvers.Query.adminConnectedApps).toBeUndefined();
		expect(typeof approve).toBe('function');
	});
});
