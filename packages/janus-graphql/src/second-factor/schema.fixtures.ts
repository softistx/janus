/** A Yoga over the instance: the SDL, the resolvers under test, and a sign-in mutation of the app's own. */

import { createSchema, createYoga } from 'graphql-yoga';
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
import type { Instance } from './instance.fixtures';

export interface Policy {
	answerToken?: boolean;
	device?: boolean;
	freshWithin?: '10m';
	guard?: SecondFactorResolversOptions['guard'];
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
