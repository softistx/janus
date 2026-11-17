/**
 * The device grant's screens (RFC 8628): the page where the user types the
 * code shown on the device. Joined to `oauthTypeDefs`.
 */
export const deviceTypeDefs: string = `"""
A device authorization (RFC 8628) waiting for the viewer's decision, for the page where the user types the code shown on the device.
"""
type OAuthDeviceRequest {
	"""
	The application on the device. Show its name and host: the user must recognise it.
	"""
	client: OAuthClient!
	"""
	The protected API the access would be granted on.
	"""
	resource: String!
	"""
	The permissions the application asked for, each with its label.
	"""
	scopes: [OAuthScope!]!
	"""
	The authorization details (RFC 9396) the device asked for, validated, as a JSON array string such as \`[{"type":"payment_initiation","actions":["initiate"]}]\`; null when it asked for none. **Render every one**: show them on the verification page, as the user approves them on another device. \`approveOAuthDeviceRequest\` allows all of them or a selection.
	"""
	authorizationDetails: String
	"""
	When the code lapses, as an ISO-8601 string.
	"""
	expiresAt: String!
}

extend type Query {
	"""
	The device authorization the user code names, for the page where the user
	types the code shown on the device. NOT_FOUND for a code that is unknown,
	lapsed or already decided, all alike, and when the server has no device
	grant.
	"""
	oauthDeviceRequest(
		"""
		The code as the user typed it, such as \`bcdf-ghjk\`: case, dashes and spaces do not matter.
		"""
		userCode: String!
	): OAuthDeviceRequest!
}

extend type Mutation {
	"""
	Allows the device authorization the user code names, all its scopes and
	authorization details or a subset of each. Needs a fresh session: STEP_UP_REQUIRED otherwise. NOT_FOUND for a
	code that is unknown, lapsed or already decided, and when the server has no
	device grant.
	"""
	approveOAuthDeviceRequest(
		"""
		The code as the user typed it, such as \`bcdf-ghjk\`.
		"""
		userCode: String!
		"""
		The names of the scopes to allow, a subset of what the device asked for. Omit or pass null to allow all of them. A scope the device did not ask for answers NOT_FOUND, like an unknown code, so send scopes taken from \`oauthDeviceRequest\`.
		"""
		scopes: [String!]
		"""
		The authorization details to allow, as a JSON array string of elements taken from \`oauthDeviceRequest\`, a subset of what the device asked for. Omit or pass null to allow all of them. A detail the device did not ask for answers NOT_FOUND, like an unasked scope. BAD_USER_INPUT when the string breaks the limits every authorization details input has (8192 bytes, 16 details, 8 levels deep, no repeated key, numbers in the safe range) or is not a JSON array of objects; its message says the shape, never the value. \`"[]"\` allows no detail. \`scopes: []\` with no detail selected, or with \`"[]"\`, is BAD_USER_INPUT before the code is looked up, whatever the code; a request that asked only for details is approved by omitting \`scopes\`, or with \`scopes: []\` and a non-empty selection. Allowing nothing of a live code is NOT_FOUND, as for a dead one.
		"""
		authorizationDetails: String
		"""
		The one object the access acts in. Omit or pass null for none. BAD_USER_INPUT when the server takes no bound object, or when it needs one and none is given; FORBIDDEN when the viewer may not bind access to it.
		"""
		bound: OAuthBoundInput
	): Boolean!
	"""
	Refuses the device authorization: the device's next poll is access_denied.
	NOT_FOUND as \`approveOAuthDeviceRequest\`.
	"""
	denyOAuthDeviceRequest(
		"""
		The code as the user typed it, such as \`bcdf-ghjk\`.
		"""
		userCode: String!
	): Boolean!
}
`;
