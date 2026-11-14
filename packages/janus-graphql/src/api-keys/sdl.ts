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
	"""
	The key's id: what \`revokeApiKey\` takes. Not the secret.
	"""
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
	When the key was created, as an ISO-8601 string.
	"""
	createdAt: String!
	"""
	When the key stops being usable, as an ISO-8601 string.
	"""
	expiresAt: String!
	"""
	When the key was last used, as an ISO-8601 string; null while it was never
	used. It moves at most once per throttle window.
	"""
	lastUsedAt: String
	"""
	When the key was revoked, as an ISO-8601 string; null while the key stands.
	"""
	revokedAt: String
}

"""
The object a key is bound to: a workspace, an account, a project… as the
application names it.
"""
type JanusApiKeyBound {
	"""
	What the object is, as the application names its kinds (\`workspace\`).
	"""
	type: String!
	"""
	The id of the object.
	"""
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
	"""
	The key that was created, as \`apiKeys\` lists it.
	"""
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
	"""
	The keys of this page, oldest first.
	"""
	items: [JanusApiKey!]!
	"""
	Pass it as \`after\` to read the next page; null on the last page.
	"""
	nextCursor: String
}

"""
The lifetimes \`createApiKey\` offers, in days, and the one it takes when
\`lifetimeDays\` is absent.
"""
type JanusApiKeyLifetimes {
	"""
	The lifetimes a new key may have, in days.
	"""
	days: [Int!]!
	"""
	The lifetime, in days, taken when \`lifetimeDays\` is absent.
	"""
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
	apiKeys(
		"""
		The object whose keys to list; absent: the one the request's context
		names, when the application binds keys.
		"""
		boundTo: ID
		"""
		The page size: a positive integer, 20 by default, at most 100.
		"""
		limit: Int
		"""
		The previous page's \`nextCursor\`; absent for the first page.
		"""
		after: String
	): JanusApiKeyPage! @authenticated
	"""
	Every key bound to the object \`boundTo\` names (or that the request's
	context names), whoever holds it: the object owner's view. Paged and
	refused as \`apiKeys\`, and NOT_FOUND when there is no object.
	"""
	boundApiKeys(
		"""
		The object whose keys to list; absent: the one the request's context names.
		"""
		boundTo: ID
		"""
		The page size: a positive integer, 20 by default, at most 100.
		"""
		limit: Int
		"""
		The previous page's \`nextCursor\`; absent for the first page.
		"""
		after: String
	): JanusApiKeyPage! @authenticated
	"""
	The lifetimes a new key may have.
	"""
	apiKeyLifetimes: JanusApiKeyLifetimes! @authenticated
}

extend type Mutation {
	"""
	Creates a key for the signed-in user. Needs a recent step-up. The key is
	bound to the object \`boundTo\` names (or that the request's context
	names) when the application binds keys, and answers its \`secret\`, the
	only time it is shown. \`lifetimeDays\` is one of \`apiKeyLifetimes.days\`
	(its \`default\` when absent; BAD_USER_INPUT otherwise); \`scopes\` are
	what the key may do (absent: whatever its user may). STEP_UP_REQUIRED
	(403) unless the session proved who it is recently, and always for a
	request signed by a key: a key never creates a key. API_KEY_INVALID (400,
	\`field\`) for a name or scopes the core cannot keep, API_KEY_LIMIT (409,
	\`maxActive\`) when the user holds the most standing keys, NOT_FOUND when
	\`authorize\` refuses. A \`name\` over 100 characters, more than 32
	\`scopes\` or one over 100 characters is BAD_USER_INPUT (400, \`field\`)
	before \`authorize\` runs.
	"""
	createApiKey(
		"""
		The label for the key, 1 to 100 characters.
		"""
		name: String!
		"""
		One of \`apiKeyLifetimes.days\`; absent: its \`default\`.
		"""
		lifetimeDays: Int
		"""
		What the key may do, at most 32 of at most 100 characters each; absent:
		whatever its user may.
		"""
		scopes: [String!]
		"""
		The object to bind the key to, at most 200 characters; absent: the one
		the request's context names, when the application binds keys.
		"""
		boundTo: ID
	): JanusCreatedApiKey! @authenticated
	"""
	Revokes a key and answers it; revoking a revoked key is not an error. The
	key is the signed-in user's own, or one bound to the object \`boundTo\`
	names (or that the request's context names), as \`authorize\` allows.
	NOT_FOUND for an id that names neither, whatever \`authorize\` answers, and
	when \`authorize\` refuses.
	"""
	revokeApiKey(
		"""
		The id of the key to revoke.
		"""
		id: ID!
		"""
		The object the key is bound to; absent: the one the request's context
		names, or none for the user's own key.
		"""
		boundTo: ID
	): JanusApiKey! @authenticated
}
`;
