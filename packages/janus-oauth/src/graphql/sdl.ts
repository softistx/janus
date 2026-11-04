/**
 * The OAuth screens' GraphQL, as SDL: put it beside your own type definitions.
 * The same text ships as `graphql/oauth.graphqls` and
 * `graphql/oauth-admin.graphqls` — `sdl.spec.ts` holds that they are
 * identical.
 *
 * Both extend your `Query` and `Mutation`, so define them yourself. Dates are
 * ISO-8601 strings: the package defines no scalar, so it cannot collide with
 * the one your schema already declares.
 *
 * ```ts
 * createSchema({ typeDefs: [janusTypeDefs, oauthTypeDefs, typeDefs], resolvers });
 * ```
 */
export const oauthTypeDefs: string = `"""
An application asking for access, or one the viewer allowed.
"""
type OAuthClient {
	"""
	The client_id. Show it on the consent screen: for a client identified by a
	metadata document it is the document's URL.
	"""
	id: ID!
	"""
	The name the client gave itself, which anyone can claim: never rely on it alone.
	"""
	name: String!
	"""
	The client_id when it is an http(s) URL, else null.
	"""
	url: String
	"""
	The host of \`url\`, else null.
	"""
	host: String
}

"""
One permission, with the label your application maps it to.
"""
type OAuthScope {
	"""
	The scope's identifier as the client asked for it and as \`approveOAuthRequest\` takes it back, for example \`read\`.
	"""
	name: String!
	"""
	The label the server was given for this scope; the name itself when none.
	"""
	label: String!
}

"""
An authorization request waiting for the viewer's decision: what the consent
screen shows.
"""
type OAuthRequest {
	"""
	The request's id, which \`oauthRequest\`, \`approveOAuthRequest\` and \`denyOAuthRequest\` take.
	"""
	id: ID!
	"""
	The application asking for access.
	"""
	client: OAuthClient!
	"""
	The protected API the access is for.
	"""
	resource: String!
	"""
	Where the client is sent back to.
	"""
	redirectUri: String!
	"""
	The host of \`redirectUri\`: show it beside the client.
	"""
	redirectHost: String!
	"""
	The permissions the client asked for, each with its label. \`approveOAuthRequest\` may allow all of them or a subset.
	"""
	scopes: [OAuthScope!]!
	"""
	When the request lapses, as an ISO-8601 string.
	"""
	expiresAt: String!
}

"""
An application the viewer allowed on a resource.
"""
type OAuthConnectedApp {
	"""
	The grant's id, which \`revokeConnectedApp\` takes.
	"""
	id: ID!
	"""
	The application the viewer allowed.
	"""
	client: OAuthClient!
	"""
	The protected API the access was granted on.
	"""
	resource: String!
	"""
	The permissions the viewer allowed, each with its label: the scopes of the last consent.
	"""
	scopes: [OAuthScope!]!
	"""
	When the viewer first allowed it, as an ISO-8601 string.
	"""
	createdAt: String!
	"""
	When the allowed scopes were last set by a consent, as an ISO-8601 string.
	"""
	updatedAt: String!
}

"""
Where to send the user agent once a request is decided.
"""
type OAuthDecision {
	"""
	302 the user agent here: the client's redirect URI with code or error, state and iss.
	"""
	redirectTo: String!
	"""
	The grant an approval opened; null for a denial.
	"""
	grantId: ID
}

extend type Query {
	"""
	The pending request \`id\` names, for the consent screen. NOT_FOUND for an
	unknown, decided or lapsed request, and for one that is not the viewer's.
	"""
	oauthRequest(
		"""
		The id of the pending request, as your authorization endpoint handed it to the consent screen.
		"""
		id: ID!
	): OAuthRequest!
	"""
	The applications the viewer allowed, oldest first.
	"""
	connectedApps: [OAuthConnectedApp!]!
}

extend type Mutation {
	"""
	Allows the request, all its scopes or a subset. Needs a fresh session:
	STEP_UP_REQUIRED otherwise, which the application's step-up answers (the
	authenticator app's code when the account has a second factor).
	"""
	approveOAuthRequest(
		"""
		The id of the pending request to allow.
		"""
		id: ID!
		"""
		The names of the scopes to allow, a subset of what the request asked for. Omit or pass null to allow all of them. BAD_USER_INPUT when one was not asked for.
		"""
		scopes: [String!]
	): OAuthDecision!
	"""
	Refuses the request.
	"""
	denyOAuthRequest(
		"""
		The id of the pending request to refuse.
		"""
		id: ID!
	): OAuthDecision!
	"""
	Takes back one of the viewer's own grants and every token it opened.
	NOT_FOUND for another account's grant.
	"""
	revokeConnectedApp(
		"""
		The grant's id: the \`id\` of an \`OAuthConnectedApp\`.
		"""
		id: ID!
	): Boolean!
}
`;

/**
 * The administrator's side: another account's grants. Put it beside
 * `oauthTypeDefs` only when you pass `admin` to `oauthResolvers()`.
 */
export const oauthAdminTypeDefs: string = `extend type Query {
	"""
	The applications an account allowed. FORBIDDEN unless the application's
	admin check allows the viewer.
	"""
	adminConnectedApps(
		"""
		The id of the account whose grants are listed.
		"""
		userId: ID!
	): [OAuthConnectedApp!]!
}

extend type Mutation {
	"""
	Takes back one of an account's grants and every token it opened.
	FORBIDDEN unless the application's admin check allows the viewer;
	NOT_FOUND when the grant is not that account's.
	"""
	adminRevokeConnectedApp(
		"""
		The id of the account that owns the grant.
		"""
		userId: ID!
		"""
		The grant's id: the \`id\` of one of that account's \`OAuthConnectedApp\`.
		"""
		id: ID!
	): Boolean!
}
`;
