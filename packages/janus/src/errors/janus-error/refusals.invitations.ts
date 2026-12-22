import { JanusError } from './base';

/** The user already holds `maxActive` standing API keys; none was made. */
export class ApiKeyLimitError extends JanusError {
	override name = 'ApiKeyLimitError';
	override readonly code = 'API_KEY_LIMIT' as const;
}

/** The service key to edit or rotate no longer stands (revoked, lapsed or already replaced); nothing was written. */
export class ApiKeyNotStandingError extends JanusError {
	override name = 'ApiKeyNotStandingError';
	override readonly code = 'API_KEY_NOT_STANDING' as const;
}

/** The name, lifetime, scopes or bound object given to `apiKeys.create` is not acceptable. */
export class ApiKeyInvalidError extends JanusError {
	override name = 'ApiKeyInvalidError';
	override readonly code = 'API_KEY_INVALID' as const;
}

/** `apiKeys.service.authorize` refused the service key, or the key cannot be made as asked: nothing was written. */
export class ApiKeyRefusedError extends JanusError {
	override name = 'ApiKeyRefusedError';
	override readonly code = 'API_KEY_REFUSED' as const;
}

/** The code or the input given to an `invitations` call is not acceptable. */
export class InvitationInvalidError extends JanusError {
	override name = 'InvitationInvalidError';
	override readonly code = 'INVITATION_INVALID' as const;
}

/** The acceptance was refused, by `invitations.beforeAccept` or by `acceptAs`'s own checks on the user: nothing was written, the invitation is still pending. */
export class InvitationRefusedError extends JanusError {
	override name = 'InvitationRefusedError';
	override readonly code = 'INVITATION_REFUSED' as const;
}

/** The scope already holds `maxPending` pending invitations; none was made. */
export class InvitationLimitError extends JanusError {
	override name = 'InvitationLimitError';
	override readonly code = 'INVITATION_LIMIT' as const;
}

/** The invitation is accepted or revoked: it cannot be sent again or revoked. */
export class InvitationNotPendingError extends JanusError {
	override name = 'InvitationNotPendingError';
	override readonly code = 'INVITATION_NOT_PENDING' as const;
}
