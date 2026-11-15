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
	Allows the device authorization the user code names, all its scopes or a
	subset. Needs a fresh session: STEP_UP_REQUIRED otherwise. NOT_FOUND for a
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
