/** The resolver map these resolvers return, and the plain objects the schema's fields read. */

import type { InvitationStatus } from '@softistx/janus';
import type { AnyUser, Context } from './index';

type Resolver<Args, Out> = (
	parent: unknown,
	args: Args,
	ctx: Context,
) => Promise<Out>;

export interface InvitationOut {
	readonly id: string;
	readonly scope: string;
	readonly email: string;
	readonly name: string;
	readonly role: string;
	readonly locale: string | null;
	readonly ref: string | null;
	readonly type: string;
	readonly status: string;
	readonly invitedBy: string | null;
	readonly createdAt: string;
	readonly updatedAt: string;
	readonly expiresAt: string;
	readonly acceptedBy: string | null;
	readonly acceptedAt: string | null;
	readonly revokedAt: string | null;
	readonly revokedBy: string | null;
	readonly resentBy: string | null;
}

export interface IssuedOut {
	readonly invitation: InvitationOut;
	/** The code with `answerCode`, else null. */
	readonly code: string | null;
}

/** The filters `invitations` and `totalCount` share: only those given. */
export interface InvitationFilter {
	readonly status?: InvitationStatus;
	readonly role?: string;
	readonly ref?: string;
	readonly lapsed?: 'exclude' | 'only';
}

export interface PageOut {
	readonly items: readonly InvitationOut[];
	readonly nextCursor: string | null;
	/**
	 * Not in the SDL: the scope and filters `totalCount` counts with, set by
	 * `invitations` once `authorize` let the scope through.
	 */
	readonly counted: {
		readonly scope: string;
		readonly filter: InvitationFilter;
	};
}

export interface PreviewOut {
	readonly id: string;
	readonly scope: string;
	readonly email: string;
	readonly name: string;
	readonly role: string;
	readonly locale: string | null;
	readonly type: string;
	/** The scope's organization name, from `describeScope`. */
	readonly organization: string | null;
	readonly expiresAt: string;
	readonly needsPassword: boolean;
}

/** What `acceptInvitation` answers; `status` picks the union member. */
export type AcceptedOut =
	| {
			readonly status: 'signedIn';
			/** For a `user` field of your own on `InvitationSignedIn`. */
			readonly user: AnyUser;
			readonly token: string | null;
			readonly userId: string;
			readonly expiresAt: string;
			readonly newDevice: boolean;
			readonly invitationId: string;
			readonly scope: string;
			readonly role: string;
	  }
	| {
			readonly status: 'secondFactor';
			readonly challenge: string;
			readonly expiresAt: string;
			readonly methods: readonly string[];
			readonly passkeyOptions: string | null;
			readonly invitationId: string;
			readonly scope: string;
	  }
	| {
			readonly status: 'signIn';
			readonly invitationId: string;
			readonly scope: string;
			readonly email: string;
	  };

/** The resolver map, keyed as `createSchema` expects. */
export interface InvitationResolvers {
	// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
	readonly Query: {
		readonly invitations: Resolver<
			{
				readonly scope: string;
				readonly status?: string | null;
				readonly role?: string | null;
				readonly ref?: string | null;
				readonly order?: 'OLDEST' | 'NEWEST' | null;
				readonly lapsed?: 'EXCLUDE' | 'ONLY' | null;
				readonly limit?: number | null;
				readonly after?: string | null;
			},
			PageOut
		>;
		readonly invitationPreview: Resolver<{ readonly code: string }, PreviewOut>;
	};
	// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
	readonly Mutation: {
		readonly issueInvitation: Resolver<
			{
				readonly scope: string;
				readonly email: string;
				readonly name: string;
				readonly role: string;
				readonly locale?: string | null;
				readonly ref?: string | null;
				readonly type?: string | null;
			},
			IssuedOut
		>;
		readonly resendInvitation: Resolver<
			{ readonly scope: string; readonly id: string },
			IssuedOut
		>;
		readonly revokeInvitation: Resolver<
			{ readonly scope: string; readonly id: string },
			InvitationOut
		>;
		readonly acceptInvitation: Resolver<
			{ readonly code: string; readonly password?: string | null },
			AcceptedOut
		>;
	};
	// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
	readonly JanusInvitationPage: {
		readonly totalCount: (page: PageOut) => Promise<number>;
	};
	// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
	readonly InvitationAcceptResult: {
		// biome-ignore lint/style/useNamingConvention: GraphQL's own name for a union's resolver.
		readonly __resolveType: (result: AcceptedOut) => string;
	};
}
