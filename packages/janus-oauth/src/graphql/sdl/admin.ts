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
