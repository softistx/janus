/**
 * The accept side of the invitation SDL: the preview and the three answers of
 * `acceptInvitation`. Part of `janusInvitationTypeDefs`, whose text it is
 * spliced into unchanged.
 */
export const acceptTypes: string = `"""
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
	"""
	The user type the invitation is for, so the page can adapt its wording or
	flow to it.
	"""
	type: String!
	"""
	The name of the scope's organization (school, clinic, workspace), from the
	application's describeScope option; null when it names none or is not
	given.
	"""
	organization: String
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
	| InvitationSignIn`;
