/**
 * The opt-in social sign-in SDL: put it beside your own type definitions when
 * users sign in with an external provider. It `extend`s your `Query` and
 * `Mutation`, and needs `janusTypeDefs` for its directives. The same text
 * ships as `graphql/janus-social.graphqls` — `sdl.spec.ts` holds that the two
 * are identical. Timestamps are ISO-8601 `String`s: no scalar to collide with.
 *
 * ```ts
 * createSchema({ typeDefs: [janusTypeDefs, janusSocialTypeDefs, typeDefs], resolvers });
 * ```
 */
export const janusSocialTypeDefs: string = `"""
One social account linked to a user: the provider's name in the
application, and the provider's own identifier of the account.
"""
type JanusSocialLink {
	"""
	The application's name for the provider (\`google\`).
	"""
	provider: String!
	"""
	The provider's identifier of the account. Pass it back to \`unlinkSocial\`;
	keep it out of logs and analytics.
	"""
	accountId: ID!
	"""
	The e-mail the provider reported when the account was linked, if any.
	"""
	email: String
	"""
	When the account was linked, as an ISO-8601 string.
	"""
	linkedAt: String!
}

"""
A social flow begun: send the visitor to \`url\`, and keep \`flow\` until the
callback.
"""
type SocialFlowStart {
	"""
	The provider's authorization URL.
	"""
	url: String!
	"""
	A secret like a session token: the BFF keeps it in its own HttpOnly
	SameSite=Lax cookie and hands it back to \`socialSignInComplete\`. Never in
	a URL or a log.
	"""
	flow: String!
	"""
	When the flow lapses, as an ISO-8601 string.
	"""
	expiresAt: String!
}

"""
A social sign-in completed: the session cookie is set on the response, or,
with \`socialResolvers({ answerToken: true })\`, the session token is answered
in \`token\` and no cookie is set. Extend this type with a \`user\` field of
your own: its parent carries the signed-in user.
"""
type SocialSignedIn {
	"""
	The session token, answered only when \`socialResolvers\` has \`answerToken:
	true\` (the session cookie is then not set); null otherwise. A secret like
	a session cookie: the BFF keeps it in its own HttpOnly cookie and sends
	it back as \`Authorization: Bearer\`. Never in a URL or a log.
	"""
	token: String
	"""
	The signed-in user's id.
	"""
	userId: ID!
	"""
	When the session expires, as an ISO-8601 string.
	"""
	expiresAt: String!
	"""
	Whether a user was made for this account.
	"""
	created: Boolean!
	"""
	Whether this call linked the account to an existing user.
	"""
	linked: Boolean!
	"""
	Whether this call took over a user who held the e-mail and never proved it.
	"""
	replaced: Boolean!
	"""
	Whether the session was opened from a device the user had not used.
	"""
	newDevice: Boolean!
	"""
	The path the flow was started with, or null.
	"""
	returnTo: String
}

"""
The user has an active second factor: confirm it with the challenge. No
session is open yet.
"""
type SocialSecondFactor {
	challenge: String!
	"""
	When the challenge lapses, as an ISO-8601 string.
	"""
	expiresAt: String!
	"""
	What can answer the challenge: \`totp\` always, and \`passkey\` when the
	user holds one. Show only these.
	"""
	methods: [String!]!
	"""
	The JSON text for \`navigator.credentials.get({ publicKey })\`, present
	exactly when \`methods\` holds \`passkey\`. Answer it with
	\`confirmSecondFactorPasskey\` (\`janusPasskeyTypeDefs\`). A \`totp\` code
	goes to \`confirmSecondFactor\` (\`janusSecondFactorTypeDefs\`).
	"""
	passkeyOptions: String
	returnTo: String
}

"""
A link flow completed: the signed-in user now has the account. Not a
sign-in, so no session is set.
"""
type SocialLinked {
	link: JanusSocialLink!
	returnTo: String
}

union SocialSignInResult = SocialSignedIn | SocialSecondFactor | SocialLinked

extend type Query {
	"""
	The signed-in user's linked social accounts, oldest first.
	"""
	socialLinks: [JanusSocialLink!]! @authenticated
}

extend type Mutation {
	"""
	Begins a sign-in with \`provider\`. \`returnTo\` is a path of this site.
	Answers the URL to send the visitor to and the flow to keep until the
	callback.
	"""
	socialSignInStart(provider: String!, returnTo: String): SocialFlowStart!
	"""
	Completes the flow with the provider's callback URL and the \`flow\` that
	\`socialSignInStart\` or \`linkSocial\` answered. A sign-in sets the session
	cookie, or answers \`token\` with \`answerToken\`.
	"""
	socialSignInComplete(callbackUrl: String!, flow: String!): SocialSignInResult!
	"""
	Begins linking an account to the signed-in user, behind a fresh proof.
	"""
	linkSocial(provider: String!, returnTo: String): SocialFlowStart!
		@authenticated
		@fresh(maxAge: 600)
	"""
	Removes one of the user's links. True when this call removed it.
	LAST_SIGN_IN_METHOD when it is the user's only way to sign in.
	"""
	unlinkSocial(provider: String!, accountId: ID!): Boolean!
		@authenticated
		@fresh(maxAge: 600)
}
`;
