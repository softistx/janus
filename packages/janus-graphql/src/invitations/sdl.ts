import { janusInvitationAcceptTypeDefs } from './sdl-accept';

/**
 * The opt-in invitation SDL: put it beside your own type definitions when
 * people are invited into a scope (an organization, a team). It `extend`s your
 * `Query` and `Mutation`, and needs `janusTypeDefs` for its directives. The
 * same text ships as `graphql/janus-invitations.graphqls` — `sdl.spec.ts`
 * holds that the two are identical. Timestamps are ISO-8601 `String`s: no
 * scalar to collide with.
 *
 * ```ts
 * createSchema({ typeDefs: [janusTypeDefs, janusInvitationTypeDefs, typeDefs], resolvers });
 * ```
 */
export const janusInvitationTypeDefs: string = `"""
An invitation into a scope (an organization, a team), as its owners see it.
The code is never here: \`issueInvitation\` and \`resendInvitation\` answer it
once.
"""
type JanusInvitation {
	id: ID!
	"""
	The organization (or any grouping) the invitation is into.
	"""
	scope: String!
	email: String!
	name: String!
	role: String!
	locale: String
	"""
	The application's opaque reference the invitation was issued with (its own
	record), or null.
	"""
	ref: String
	"""
	The user type the invitation is for, one of the configured types; an
	invitation stored before types existed reads as the first one.
	"""
	type: String!
	"""
	\`pending\`, \`accepted\` or \`revoked\`. A \`pending\` invitation past
	\`expiresAt\` is lapsed: it cannot be previewed or accepted, and
	\`resendInvitation\` gives it a new code.
	"""
	status: String!
	"""
	The id of the user who sent it, or null when the system issued it.
	"""
	invitedBy: ID
	"""
	Timestamps, as ISO-8601 strings.
	"""
	createdAt: String!
	updatedAt: String!
	expiresAt: String!
	acceptedBy: ID
	acceptedAt: String
	revokedAt: String
	"""
	The id of the user who revoked it, or null.
	"""
	revokedBy: ID
	"""
	The id of the user who last sent it again, or null.
	"""
	resentBy: ID
}

"""
An invitation just issued or sent again.
"""
type JanusIssuedInvitation {
	invitation: JanusInvitation!
	"""
	The code, a secret: null unless \`answerCode\` is on. It belongs in the
	invitation e-mail's link, never in a URL you log or a response a cache
	keeps (the response is \`no-store\`).
	"""
	code: String
}

"""
One page of a scope's invitations. \`nextCursor\` is null on the last page.
"""
type JanusInvitationPage {
	items: [JanusInvitation!]!
	nextCursor: String
	"""
	How many invitations of the scope match the filters (\`status\`, \`role\`,
	\`ref\`), whatever the paging. Counted only when selected. A \`pending\`
	invitation past \`expiresAt\` still counts, as it is still listed.
	"""
	totalCount: Int!
}

"""
The order of a scope's invitations: by creation.
"""
enum JanusInvitationOrder {
	OLDEST
	NEWEST
}

${janusInvitationAcceptTypeDefs}

extend type Query {
	"""
	One scope's invitations, \`OLDEST\` first unless \`order\` says \`NEWEST\`.
	\`status\` is \`pending\`, \`accepted\` or \`revoked\` (BAD_USER_INPUT
	otherwise); \`role\` and \`ref\` keep the invitations with exactly that role
	or reference; \`limit\` is a positive integer, 20 by default and at most
	100; \`after\` is the previous page's \`nextCursor\`, in the same order.
	NOT_FOUND when the application's \`authorize\` refuses the scope.
	"""
	invitations(
		scope: String!
		status: String
		role: String
		ref: String
		order: JanusInvitationOrder
		limit: Int
		after: String
	): JanusInvitationPage! @authenticated
	"""
	What \`code\` names, without spending it. INVITATION_INVALID (400) for
	any code that names no pending, unlapsed invitation. Open to anybody: the
	code is a secret (send it in the variables of a POST, never in a URL), and
	the field is not throttled here.
	"""
	invitationPreview(code: String!): JanusInvitationPreview!
}

extend type Mutation {
	"""
	Invites \`email\` into \`scope\` with \`role\`; the inviter is the signed-in
	user. Issuing again for an address that has a pending invitation revokes
	it and makes a new one. INVITATION_INVALID (\`field\`) for an input that
	cannot be kept, INVITATION_LIMIT (\`maxActive\`) when the scope is full,
	NOT_FOUND when \`authorize\` refuses. \`ref\` is an opaque reference to your
	own record (1 to 100 characters), answered back and usable as a filter of
	\`invitations\`. \`type\` is the user type the invitee becomes: required when
	the instance configures several user types (null or absent means the
	instance's single type), INVITATION_INVALID
	(\`field: 'type'\`) when absent then, or when it names none of them.
	"""
	issueInvitation(
		scope: String!
		email: String!
		name: String!
		role: String!
		locale: String
		ref: String
		type: String
	): JanusIssuedInvitation! @authenticated
	"""
	A new code and lifetime for a pending invitation, lapsed or not; the old
	code stops working. NOT_FOUND for an id of another scope,
	INVITATION_NOT_PENDING (409) when it is accepted or revoked.
	"""
	resendInvitation(scope: String!, id: ID!): JanusIssuedInvitation!
		@authenticated
	"""
	Takes a pending invitation back. NOT_FOUND as \`resendInvitation\`,
	INVITATION_NOT_PENDING (409) when it is accepted or already revoked.
	"""
	revokeInvitation(scope: String!, id: ID!): JanusInvitation! @authenticated
	"""
	Accepts the invitation \`code\` names: the code proves the invitee's inbox.
	A new invitee, an account whose e-mail was never proved, or a proved account
	with no password yet (given one) is signed in (the session cookie, or \`token\`
	with \`answerToken\`); a proved user who already has a password (the password
	given is ignored), or who has none and gave none, is answered
	\`InvitationSignIn\` and is not. INVITATION_INVALID (400) for a code that names no pending
	invitation, PASSWORD_REQUIRED (400) when a password is needed and absent.
	INVITATION_REFUSED (403) when the application's \`beforeAccept\` refused, with
	nothing written.
	Open to anybody and not throttled here.
	"""
	acceptInvitation(code: String!, password: String): InvitationAcceptResult!
}
`;
