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
}

"""
What a code names, for the page the invitee lands on: the content of the
invitation, nothing about who sent it or how it stands.
"""
type JanusInvitationPreview {
	id: ID!
	scope: String!
	email: String!
	name: String!
	role: String!
	locale: String
	expiresAt: String!
	"""
	Whether the page should ask for a password: false for a user type with no
	password, or somebody who already has an account with a proved e-mail and a
	password.
	"""
	needsPassword: Boolean!
}

"""
The invitation was accepted and a session was opened: a new invitee, an
account whose e-mail was never proved, or a proved account with no password
yet, given one.
"""
type InvitationSignedIn {
	"""
	The session token, only with \`answerToken\`; otherwise the session
	cookie is set and this is null.
	"""
	token: String
	userId: ID!
	"""
	When the session ends, as an ISO-8601 string.
	"""
	expiresAt: String!
	newDevice: Boolean!
	invitationId: ID!
	scope: String!
	role: String!
}

"""
The invitation was accepted and a second factor is still to prove: confirm
it with the challenge. No session is open yet. The challenge is a secret:
never in a URL or a log.
"""
type InvitationSecondFactor {
	challenge: String!
	"""
	When the challenge lapses, as an ISO-8601 string.
	"""
	expiresAt: String!
	"""
	What can answer the challenge: \`totp\` always, and \`passkey\` when the
	user holds one.
	"""
	methods: [String!]!
	"""
	The JSON text for \`navigator.credentials.get({ publicKey })\`, present
	exactly when \`methods\` holds \`passkey\`.
	"""
	passkeyOptions: String
	invitationId: ID!
	scope: String!
}

"""
The address belongs to a proved user who already has a password (the password
given is ignored), or who has none and gave none. They are NOT signed in: an
invitation proves the inbox, not who holds the account. Send them to the
sign-in page.
"""
type InvitationSignIn {
	invitationId: ID!
	scope: String!
	email: String!
}

union InvitationAcceptResult =
	| InvitationSignedIn
	| InvitationSecondFactor
	| InvitationSignIn

extend type Query {
	"""
	One scope's invitations, oldest first. \`status\` is \`pending\`, \`accepted\`
	or \`revoked\` (BAD_USER_INPUT otherwise); \`limit\` is a positive integer,
	20 by default and at most 100. NOT_FOUND when the application's
	\`authorize\` refuses the scope.
	"""
	invitations(
		scope: String!
		status: String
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
	NOT_FOUND when \`authorize\` refuses.
	"""
	issueInvitation(
		scope: String!
		email: String!
		name: String!
		role: String!
		locale: String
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
