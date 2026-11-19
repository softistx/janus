/**
 * The opt-in TOTP second-factor SDL: put it beside your own type definitions
 * when users may hold an authenticator app (`janus({ secondFactor })`). It
 * `extend`s your `Query` and `Mutation`, and needs `janusTypeDefs` for
 * `@authenticated`. The same text ships as
 * `graphql/janus-second-factor.graphqls` — `sdl.spec.ts` holds that the two
 * are identical. Timestamps are ISO-8601 `String`s: no scalar to collide with.
 *
 * ```ts
 * createSchema({ typeDefs: [janusTypeDefs, janusSecondFactorTypeDefs, typeDefs], resolvers });
 * ```
 */
export const janusSecondFactorTypeDefs: string = `"""
Whether the signed-in user's TOTP second factor is active.
"""
type JanusSecondFactorStatus {
	"""
	True once the factor is active: a sign-in then asks for a code. A factor
	that was started and never activated is not enabled.
	"""
	enabled: Boolean!
	"""
	The recovery codes not yet used. Null without an active factor, 0 when
	all are spent (regenerate them).
	"""
	recoveryCodesLeft: Int
}

"""
A factor started, not yet active: load \`secret\` or \`uri\` into the
authenticator app, then give its first code to \`activateSecondFactor\`.
Never cached, never logged.
"""
type JanusSecondFactorEnrolment {
	"""
	The TOTP secret in base32, for a user who types it in.
	"""
	secret: String!
	"""
	The \`otpauth://\` URI to render as a QR code.
	"""
	uri: String!
}

"""
Ten recovery codes, from \`activateSecondFactor\` or
\`regenerateRecoveryCodes\`. Shown once: no call answers them again.
"""
type JanusRecoveryCodes {
	recoveryCodes: [String!]!
}

"""
A sign-in that needs a second factor: no session is open yet. Build it in
your own sign-in resolver from the core's \`secondFactor\` answer with
\`secondFactorChallengeOut\`, then answer it with \`confirmSecondFactor\` or
\`recoverSecondFactor\`. The challenge is a secret like a session token: never
in a URL or a log.
"""
type JanusSecondFactorChallenge {
	challenge: String!
	"""
	When the challenge lapses, as an ISO-8601 string.
	"""
	expiresAt: String!
	"""
	What can answer it: \`totp\` always, and \`passkey\` when the user holds one.
	"""
	methods: [String!]!
	"""
	The JSON text for \`navigator.credentials.get({ publicKey })\`, present
	exactly when \`methods\` holds \`passkey\`.
	"""
	passkeyOptions: String
}

"""
A second-factor sign-in completed: the session cookie is set on the response,
or, with \`secondFactorResolvers({ answerToken: true })\`, the session token is
answered in \`token\` and no cookie is set. Extend this type with a \`user\`
field of your own: its parent carries the signed-in user.
"""
type SecondFactorSignedIn {
	"""
	The session token, answered only with \`answerToken: true\`; null
	otherwise. A secret like a session cookie: never in a URL or a log.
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
	The recovery codes left after \`recoverSecondFactor\` spent one; null after
	\`confirmSecondFactor\`.
	"""
	recoveryCodesLeft: Int
	"""
	The proof that completed the sign-in: \`totp\` after
	\`confirmSecondFactor\`, \`recovery\` after \`recoverSecondFactor\`. The
	session's \`amr\` holds \`otp\` for \`totp\` and \`rec\` for \`recovery\`.
	"""
	method: String!
}

"""
A step-up under way: keep \`challenge\` (never in a URL) and give it to
\`confirmStepUp\` with the code.
"""
type JanusStepUpChallenge {
	"""
	How the code is delivered: \`email\` (a code sent to the user's address by
	your \`sendStepUpCode\`) or \`secondFactor\` (the code of the user's
	authenticator app; nothing is sent).
	"""
	via: String!
	challenge: String!
	"""
	When the challenge lapses, as an ISO-8601 string.
	"""
	expiresAt: String!
}

"""
A step-up confirmed: the request's session proved who it is just now.
"""
type JanusStepUpConfirmed {
	"""
	When the session last proved who it is, as an ISO-8601 string.
	"""
	confirmedAt: String!
	"""
	Until when it counts as fresh (\`confirmedAt\` plus \`freshWithin\`), as an
	ISO-8601 string. Null when \`secondFactorResolvers\` was given no
	\`freshWithin\`.
	"""
	confirmedUntil: String
}

extend type Query {
	"""
	The signed-in user's second factor: whether it is active, and the
	recovery codes left. Put the same resolver on your \`Viewer.secondFactor\`
	with \`secondFactorViewerFields\`.
	"""
	secondFactor: JanusSecondFactorStatus! @authenticated
	"""
	Until when the request's session counts as freshly confirmed: its
	sign-in or last step-up plus \`freshWithin\`. In the past once it no longer
	does; null without \`freshWithin\` or without a session.
	"""
	sessionConfirmedUntil: String
}

extend type Mutation {
	"""
	Redeems a sign-in's challenge with the code of the authenticator app.
	Five attempts per challenge (CODE_INVALID with attemptsLeft). Sets the
	session cookie, or answers \`token\` with \`answerToken\`, and the device
	cookie.
	"""
	confirmSecondFactor(challenge: String!, code: String!): SecondFactorSignedIn!
	"""
	Redeems a sign-in's challenge with a recovery code instead, for a lost
	phone. The code is spent and \`recoveryCodesLeft\` answers what remains.
	Refused as \`confirmSecondFactor\`.
	"""
	recoverSecondFactor(
		challenge: String!
		recoveryCode: String!
	): SecondFactorSignedIn!
	"""
	Starts a factor and answers the secret and the URI to show as a QR code.
	SECOND_FACTOR_ACTIVE when one is active. With \`freshWithin\`, needs a
	fresh session (STEP_UP_REQUIRED).
	"""
	enrollSecondFactor: JanusSecondFactorEnrolment! @authenticated
	"""
	Checks the app's first code and makes the factor active; answers the ten
	recovery codes, once. CODE_INVALID, SECOND_FACTOR_NOT_ENROLLED. With
	\`freshWithin\`, needs a fresh session.
	"""
	activateSecondFactor(code: String!): JanusRecoveryCodes! @authenticated
	"""
	Replaces all the recovery codes with ten new ones, on a current code of
	the app. Counted five per user per 15 minutes (CODE_INVALID with
	attemptsLeft, or reason \`throttled\` and \`retryAfter\`). With
	\`freshWithin\`, needs a fresh session.
	"""
	regenerateRecoveryCodes(code: String!): JanusRecoveryCodes! @authenticated
	"""
	Turns the factor off, on a current code of the app, checked by a step-up
	of the request's session. SECOND_FACTOR_NOT_ENROLLED without an active
	factor. With \`freshWithin\`, needs a fresh session.
	"""
	disableSecondFactor(code: String!): Boolean! @authenticated
	"""
	Starts a step-up for the request's session: the app's code when the user
	has an active second factor, else a code sent by \`sendStepUpCode\`.
	"""
	requestStepUp: JanusStepUpChallenge! @authenticated
	"""
	Confirms the step-up with its challenge and code: the request's session
	proved who it is just now. CODE_INVALID with attemptsLeft, TOKEN_UNKNOWN,
	TOKEN_SPENT, TOKEN_EXPIRED.
	"""
	confirmStepUp(challenge: String!, code: String!): JanusStepUpConfirmed!
		@authenticated
}
`;
