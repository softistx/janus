/**
 * The opt-in passkey SDL: put it beside your own type definitions when users
 * hold passkeys as a second factor. It `extend`s your `Query` and `Mutation`,
 * and needs `janusTypeDefs` for `@authenticated`. The same text ships as
 * `graphql/janus-passkeys.graphqls` — `sdl.spec.ts` holds that the two are
 * identical. Timestamps are ISO-8601 `String`s and WebAuthn JSON travels as
 * `String`s too: no scalar to collide with.
 *
 * ```ts
 * createSchema({ typeDefs: [janusTypeDefs, janusPasskeyTypeDefs, typeDefs], resolvers });
 * ```
 */
export const janusPasskeyTypeDefs: string = `"""
One passkey a user registered. Never carries the public key or the counter.
"""
type JanusPasskey {
	"""
	The authenticator's credential id, base64url. Pass it back to
	\`renamePasskey\` and \`removePasskey\`.
	"""
	credentialId: ID!
	"""
	The name the user gave it.
	"""
	name: String!
	"""
	What the authenticator reported at registration (\`internal\`, \`usb\`).
	"""
	transports: [String!]!
	"""
	The authenticator model, for an icon or a label.
	"""
	aaguid: String!
	"""
	Whether the credential may be synced across the user's devices.
	"""
	backupEligible: Boolean!
	"""
	Whether it is synced now.
	"""
	backedUp: Boolean!
	"""
	When it was registered, as an ISO-8601 string.
	"""
	createdAt: String!
	"""
	When it last answered a challenge, as an ISO-8601 string, or null.
	"""
	lastUsedAt: String
}

"""
A registration begun: give \`options\` to the browser and keep \`challenge\`
until \`registerPasskey\`.
"""
type JanusPasskeyRegistration {
	"""
	The JSON text for \`navigator.credentials.create({ publicKey })\`, as the
	verifier shaped it.
	"""
	options: String!
	"""
	The secret \`registerPasskey\` spends, once. Never in a URL or a log.
	"""
	challenge: String!
	"""
	When the challenge lapses, as an ISO-8601 string.
	"""
	expiresAt: String!
}

"""
A passkey sign-in completed: the session cookie is set on the response, or,
with \`passkeyResolvers({ answerToken: true })\`, the session token is
answered in \`token\` and no cookie is set. Extend this type with a \`user\`
field of your own: its parent carries the signed-in user.
"""
type PasskeySignedIn {
	"""
	The session token, answered only when \`passkeyResolvers\` has
	\`answerToken: true\`; null otherwise. A secret like a session cookie:
	never in a URL or a log.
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
	Whether the session was opened from a device the user had not used.
	"""
	newDevice: Boolean!
	"""
	\`passkey\` after \`confirmSecondFactorPasskey\`, the proof that completed
	the second factor; null after \`passkeySignIn\`, a first factor.
	"""
	method: String
}

extend type Query {
	"""
	The signed-in user's passkeys, oldest first.
	"""
	passkeys: [JanusPasskey!]! @authenticated
	"""
	Makes a registration challenge and the options the browser needs. Only a
	user with an active TOTP can register a passkey
	(SECOND_FACTOR_NOT_ENROLLED otherwise).
	"""
	passkeyRegistrationOptions: JanusPasskeyRegistration! @authenticated
}

extend type Mutation {
	"""
	Finishes a registration with what \`navigator.credentials.create\`
	answered, as a JSON string, and a name of 1 to 100 characters. Needs a
	session that proved who it is recently (STEP_UP_REQUIRED). The challenge
	is spent even when the response does not verify (PASSKEY_INVALID): ask for
	new options.
	"""
	registerPasskey(
		challenge: String!
		response: String!
		name: String!
	): JanusPasskey! @authenticated
	"""
	Renames one of the user's passkeys. False when it is not theirs or not
	there.
	"""
	renamePasskey(credentialId: ID!, name: String!): Boolean! @authenticated
	"""
	Removes one of the user's passkeys. True when this call removed it. Needs
	a session that proved who it is recently (STEP_UP_REQUIRED).
	"""
	removePasskey(credentialId: ID!): Boolean! @authenticated
	"""
	Redeems a sign-in's second-factor challenge with what
	\`navigator.credentials.get\` answered, as a JSON string. Five attempts per
	challenge, shared with the TOTP code (CODE_INVALID with attemptsLeft). Sets
	the session cookie, or answers \`token\` with \`answerToken\`, and the
	device cookie.
	"""
	confirmSecondFactorPasskey(
		challenge: String!
		assertion: String!
	): PasskeySignedIn!
}
`;
