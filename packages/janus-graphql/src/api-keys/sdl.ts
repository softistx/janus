/**
 * The opt-in API key SDL: put it beside your own type definitions when users
 * create keys for themselves (a CLI, an MCP client, a script). It `extend`s
 * your `Query` and `Mutation`, and needs `janusTypeDefs` for its directives.
 * The same text ships as `graphql/janus-api-keys.graphqls` — `sdl.spec.ts`
 * holds that the two are identical. Timestamps are ISO-8601 `String`s: no
 * scalar to collide with.
 *
 * ```ts
 * createSchema({ typeDefs: [janusTypeDefs, apiKeysTypeDefs, typeDefs], resolvers });
 * ```
 */
export const apiKeysTypeDefs: string = `"""
A personal API key, as its holder and the bound object's owners see it. The
secret is never here: \`createApiKey\` answers it once.
"""
type JanusApiKey {
	id: ID!
	"""
	The id of the user who holds the key.
	"""
	userId: ID!
	"""
	The label its holder chose, 1 to 100 characters.
	"""
	name: String!
	"""
	The start of the token: its prefix and the first characters of its id
	(\`sl_0192ab…\`). Enough to recognise the key, not to use it.
	"""
	prefix: String!
	"""
	What the key may do, as given at creation (\`mcp:read\`), or null for a key
	that may do whatever its user may. Janus never enforces them: the
	application does, where it serves the key's requests.
	"""
	scopes: [String!]
	"""
	The one object the key acts in, or null for an unbound key.
	"""
	bound: JanusApiKeyBound
	"""
	\`ACTIVE\`, \`REVOKED\` or \`EXPIRED\`.
	"""
	status: JanusApiKeyStatus!
	"""
	Timestamps, as ISO-8601 strings. \`lastUsedAt\` is null while the key was
	never used, and moves at most once per throttle window; \`revokedAt\` is
	null while the key stands.
	"""
	createdAt: String!
	expiresAt: String!
	lastUsedAt: String
	revokedAt: String
}

"""
The object a key is bound to: a workspace, an account, a project… as the
application names it.
"""
type JanusApiKeyBound {
	type: String!
	id: ID!
}

"""
Whether a key can still be used.
"""
enum JanusApiKeyStatus {
	"""
	Usable until \`expiresAt\`.
	"""
	ACTIVE
	"""
	Revoked (\`revokedAt\`): refused from then on.
	"""
	REVOKED
	"""
	Past \`expiresAt\` without being revoked.
	"""
	EXPIRED
}

"""
A key just created: \`secret\` is the whole token, answered this once.
"""
type JanusCreatedApiKey {
	apiKey: JanusApiKey!
	"""
	The whole token (\`sl_…\`). Shown only in this answer and never stored: a
	lost secret is a new key. The response is \`no-store\`.
	"""
	secret: String!
}

"""
One page of keys, oldest first. \`nextCursor\` is null on the last page; a page
may hold fewer than \`limit\` keys and still have a next one.
"""
type JanusApiKeyPage {
	items: [JanusApiKey!]!
	nextCursor: String
}

"""
The lifetimes \`createApiKey\` offers, in days, and the one it takes when
\`lifetimeDays\` is absent.
"""
type JanusApiKeyLifetimes {
	days: [Int!]!
	default: Int!
}

extend type Query {
	"""
	The signed-in user's own keys — standing, revoked and expired — oldest
	first; when the application binds keys, only those bound to the object
	\`boundTo\` names (or that the request's context names). \`limit\` is a
	positive integer, 20 by default and at most 100; \`after\` is the previous
	page's \`nextCursor\`. NOT_FOUND when the application's \`authorize\` refuses,
	or \`boundTo\` names no object. A \`boundTo\` empty or over 200 characters is
	BAD_USER_INPUT (\`field\`).
	"""
	apiKeys(boundTo: ID, limit: Int, after: String): JanusApiKeyPage!
		@authenticated
	"""
	Every key bound to the object \`boundTo\` names (or that the request's
	context names), whoever holds it: the object owner's view. Paged and
	refused as \`apiKeys\`, and NOT_FOUND when there is no object.
	"""
	boundApiKeys(boundTo: ID, limit: Int, after: String): JanusApiKeyPage!
		@authenticated
	"""
	The lifetimes a new key may have.
	"""
	apiKeyLifetimes: JanusApiKeyLifetimes! @authenticated
}

extend type Mutation {
	"""
	Creates a key for the signed-in user, bound to the object \`boundTo\` names
	(or that the request's context names) when the application binds keys, and
	answers its \`secret\`, the only time it is shown. \`lifetimeDays\` is one of
	\`apiKeyLifetimes.days\` (its \`default\` when absent; BAD_USER_INPUT
	otherwise); \`scopes\` are what the key may do (absent: whatever its user
	may). STEP_UP_REQUIRED (403) unless the session proved who it is recently,
	and always for a request signed by a key: a key never creates a key.
	API_KEY_INVALID (400, \`field\`) for a name or scopes the core cannot keep,
	API_KEY_LIMIT (409, \`maxActive\`) when the user holds the most standing
	keys, NOT_FOUND when \`authorize\` refuses. A \`name\` over 100 characters,
	more than 32 \`scopes\` or one over 100 characters is BAD_USER_INPUT (400,
	\`field\`) before \`authorize\` runs.
	"""
	createApiKey(
		name: String!
		lifetimeDays: Int
		scopes: [String!]
		boundTo: ID
	): JanusCreatedApiKey! @authenticated
	"""
	Revokes a key and answers it; revoking a revoked key is not an error. The
	key is the signed-in user's own, or one bound to the object \`boundTo\`
	names (or that the request's context names), as \`authorize\` allows.
	NOT_FOUND for an id that names neither, whatever \`authorize\` answers, and
	when \`authorize\` refuses.
	"""
	revokeApiKey(id: ID!, boundTo: ID): JanusApiKey! @authenticated
}
`;
