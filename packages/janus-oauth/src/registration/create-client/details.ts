/** The authorization detail types of a new client. */

/** The detail types a client lists must be strings that a resource declares. */
export function checkDetailTypes(
	listed: readonly string[] | undefined,
	declared: readonly string[],
): void {
	if (listed === undefined) return;
	if (
		!Array.isArray(listed) ||
		listed.some((type) => typeof type !== 'string')
	) {
		throw new TypeError(
			'createClient: authorizationDetailsTypes must be a list of strings',
		);
	}
	if (listed.some((type) => !declared.includes(type))) {
		throw new TypeError(
			'createClient: authorizationDetailsTypes lists a type no resource declares (resources[url].authorizationDetails of createOAuthServer)',
		);
	}
}
