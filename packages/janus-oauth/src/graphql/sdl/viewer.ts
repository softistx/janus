/**
 * The OAuth screens' GraphQL, as SDL: put it beside your own type definitions.
 * The same text ships as `graphql/oauth.graphqls` and
 * `graphql/oauth-admin.graphqls` — `../sdl.spec.ts` holds that they are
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
export const oauthViewerTypeDefs: string = `"""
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
	The authorization details (RFC 9396) the client asked for, validated, as a JSON array string such as \`[{"type":"payment_initiation","actions":["initiate"]}]\`; null when it asked for none. **Render every one**: approving allows all of them.
	"""
	authorizationDetails: String
	"""
	The \`acr_values\` the client asked for, in its order; empty when it sent none. The server only keeps them: the application decides what proof to demand before \`approveOAuthRequest\`.
	"""
	acrValues: [String!]!
	"""
	The \`max_age\` in seconds the client asked for (the longest time since the viewer last signed in); null when it sent none. The server does not check the age; it only refuses an approval whose authentication time is unknown.
	"""
	maxAge: Int
	"""
	The \`prompt\` values the client asked for (\`login\`, \`consent\`, \`select_account\`, \`none\`); empty when it sent none. Not enforced by the server.
	"""
	prompt: [String!]!
	"""
	The \`login_hint\` the client sent, to prefill or route the sign-in; null when it sent none.
	"""
	loginHint: String
	"""
	When the request lapses, as an ISO-8601 string.
	"""
	expiresAt: String!
}

"""
The one object a grant acts in, as the application names it: a workspace, an
organization. The access token's caller is pinned to it.
"""
type OAuthBound {
	"""
	The object's kind, as the application names it, for example \`workspace\`.
	"""
	type: String!
	"""
	The object's id.
	"""
	id: ID!
}

"""
An object to bind a grant to, or to list the connected applications of.
"""
input OAuthBoundInput {
	"""
	The object's kind, as the application names it, for example \`workspace\`: 1 to 64 characters.
	"""
	type: String!
	"""
	The object's id: 1 to 200 characters.
	"""
	id: ID!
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
	The authorization details (RFC 9396) the viewer allowed, exactly as the last consent kept them, as a JSON array string such as \`[{"type":"payment_initiation","actions":["initiate"]}]\`; null when the grant holds none.
	"""
	authorizationDetails: String
	"""
	True when the stored authorization details cannot be read: authorizationDetails is then null although the grant may hold some. Treat it as holding more than any grant it is compared with, and offer to revoke it. False on every healthy grant.
	"""
	detailsUnreadable: Boolean!
	"""
	When the viewer first allowed it, as an ISO-8601 string.
	"""
	createdAt: String!
	"""
	When the allowed scopes were last set by a consent, as an ISO-8601 string.
	"""
	updatedAt: String!
	"""
	The object the access is bound to, which the application acts in for this client; null for none.
	"""
	bound: OAuthBound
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
	connectedApps(
		"""
		Only the applications bound to this object. Omit or pass null for all of them.
		"""
		bound: OAuthBoundInput
	): [OAuthConnectedApp!]!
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
		"""
		The authorization details (RFC 9396) to allow, as a JSON array string of elements taken from \`oauthRequest\`, a subset of what the client asked for. Omit or pass null to allow all of them; \`"[]"\` allows none. The grant keeps exactly these. BAD_USER_INPUT when a detail was not asked for or was changed, when the request asked for none, or when the string breaks the limits every authorization details input has (8192 bytes, 16 details, 8 levels deep, no repeated key, numbers in the safe range) or is not a JSON array of objects; its message says the shape, never the value. Allowing neither a scope nor a detail (\`scopes: []\` with \`"[]"\`) is BAD_USER_INPUT.
		"""
		authorizationDetails: String
		"""
		The one object the access acts in, for example the workspace the viewer picked on the consent screen. Omit or pass null for none. Approving again with another object, or none, revokes the tokens the access opened. BAD_USER_INPUT when the server takes no bound object, or when it needs one and none is given; FORBIDDEN when the viewer may not bind access to it.
		"""
		bound: OAuthBoundInput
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
