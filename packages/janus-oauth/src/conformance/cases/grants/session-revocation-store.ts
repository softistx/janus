import type { OAuthSessionRevocation, OAuthStore } from '../../../store/types';

type SessionRevocationStore = OAuthStore & Required<OAuthSessionRevocation>;

const isSessionRevocationStore = (
	store: OAuthStore,
): store is SessionRevocationStore =>
	store.revokeSession !== undefined && store.isSessionRevoked !== undefined;

/**
 * The store with its `sessionRevocation` capability, `null` when it has none
 * (the case then passes untried), or a failure when it has only half: the
 * suite never runs a half capability.
 */
export function sessionRevocationStoreOf(
	store: OAuthStore,
): SessionRevocationStore | null {
	if (isSessionRevocationStore(store)) return store;
	const { revokeSession, isSessionRevoked } = store;
	if (revokeSession === undefined && isSessionRevoked === undefined) {
		return null;
	}
	throw new Error(
		'the store has only one of revokeSession() and isSessionRevoked(): the sessionRevocation capability is both methods or neither',
	);
}
