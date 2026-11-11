import type { InvitationStore } from './types';

/** The methods an invitation store must answer, in the order the port declares them. */
const REQUIRED = [
	'insertInvitation',
	'findInvitation',
	'findInvitationByCodeHash',
	'listScopeInvitations',
	'countPendingInvitations',
	'updateInvitation',
	'deleteScopeInvitations',
] as const;

/** What `assertInvitationStore` found beyond the required methods. */
export interface InvitationStoreCapabilities {
	/** Whether `deleteExpiredInvitations` is implemented. */
	readonly collectExpired: boolean;
}

/**
 * Checks that a store answers every method of the {@link InvitationStore}
 * port, and reports its optional capability. The net for a JavaScript caller,
 * as `assertApiKeyStore` is for the API key store; a bare `TypeError`, since a
 * missing method can only come from how the application was wired.
 *
 * `where` names the call the consumer wrote, so the sentence says what to fix.
 */
export function assertInvitationStore(
	store: unknown,
	where: string,
): InvitationStoreCapabilities {
	if (typeof store !== 'object' || store === null) {
		throw new TypeError(`${where}: the invitation store must be an object`);
	}

	const methods = store as Record<string, unknown>;
	for (const method of REQUIRED) {
		if (typeof methods[method] !== 'function') {
			throw new TypeError(
				`${where}: the invitation store has no method ${method}, which the port requires`,
			);
		}
	}

	const pending = methods['findPendingInvitation'];
	if (pending !== undefined && typeof pending !== 'function') {
		throw new TypeError(
			`${where}: the invitation store's findPendingInvitation must be a function or absent`,
		);
	}

	const found = methods['deleteExpiredInvitations'];
	if (found !== undefined && typeof found !== 'function') {
		throw new TypeError(
			`${where}: the invitation store's deleteExpiredInvitations must be a function or absent`,
		);
	}
	return { collectExpired: found !== undefined };
}
