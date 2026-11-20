/** The subject of a token: a user, or the client itself (the `client_credentials` grant). */

/** Whom a token is about. */
export type OAuthSubjectType = 'user' | 'client';

/**
 * A client-only token has no user: its `userId` is the client's own id, the
 * grant it stands under is `(client, client, resource)`, and its `sub` claim
 * is the client id (RFC 6749 §4.4). Ids of users and clients come from
 * different minters, so the two never meet.
 */
export function subjectTypeOf(record: {
	readonly userId: string;
	readonly clientId: string;
}): OAuthSubjectType {
	return record.userId === record.clientId ? 'client' : 'user';
}

/** `{ subjectType: 'client' }` for a client-only token, else `{}`: spread into a context, so a user's contexts stay as they were. */
export function clientSubject(record: {
	readonly userId: string;
	readonly clientId: string;
}): { readonly subjectType?: 'client' } {
	return subjectTypeOf(record) === 'client' ? { subjectType: 'client' } : {};
}
