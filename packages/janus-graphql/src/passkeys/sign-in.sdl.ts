/**
 * The opt-in first-factor passkey SDL: put it beside `janusPasskeyTypeDefs`
 * (it uses that SDL's `PasskeySignedIn`) when `janus()` has
 * `passkeys: { firstFactor: true }`. It `extend`s your `Query` and `Mutation`.
 * The same text ships as `graphql/janus-passkey-sign-in.graphqls` —
 * `sign-in.sdl.spec.ts` holds that the two are identical.
 *
 * ```ts
 * createSchema({
 *   typeDefs: [janusTypeDefs, janusPasskeyTypeDefs, janusPasskeySignInTypeDefs, typeDefs],
 *   resolvers: passkeyResolvers({ auth, firstFactor: true }),
 * });
 * ```
 */
export const janusPasskeySignInTypeDefs: string = `"""
A passkey sign-in begun: give \`options\` to the browser and keep \`challenge\`
until \`passkeySignIn\`.
"""
type JanusPasskeySignInChallenge {
	"""
	The JSON text for \`navigator.credentials.get({ publicKey })\`, with no
	credential named: the browser offers the discoverable passkeys it holds.
	"""
	options: String!
	"""
	The secret \`passkeySignIn\` spends, once. Never in a URL or a log.
	"""
	challenge: String!
	"""
	When the challenge lapses, as an ISO-8601 string.
	"""
	expiresAt: String!
}

extend type Query {
	"""
	Makes a sign-in challenge and the options the browser needs. Anyone may
	ask: rate-limit it where requests enter, as each call stores one
	short-lived token. The response is never cached.
	"""
	passkeySignInOptions: JanusPasskeySignInChallenge!
}

extend type Mutation {
	"""
	Signs in with a passkey alone, with what \`navigator.credentials.get\`
	answered, as a JSON string: no password and no code. One attempt per
	challenge: a refusal is CREDENTIALS_INVALID, 401, and asks for new options;
	a missing, spent or lapsed challenge is TOKEN_UNKNOWN, TOKEN_SPENT or
	TOKEN_EXPIRED. Sets the session cookie, or answers \`token\` with
	\`answerToken\`, and the device cookie.
	"""
	passkeySignIn(challenge: String!, assertion: String!): PasskeySignedIn!
}
`;
