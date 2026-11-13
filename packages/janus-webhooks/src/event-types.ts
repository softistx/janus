import type { UserEventType } from '@softistx/janus';

/**
 * Every user event type, once: `satisfies` fails to compile the day
 * `@softistx/janus` adds another, so neither `webhooks()` nor `verifyWebhook`
 * can go on refusing it unnoticed.
 */
const EVENT_TYPES = {
	'user.created': true,
	'user.emailVerified': true,
	'user.passwordReset': true,
	'user.passwordChanged': true,
	'user.emailChanged': true,
	'user.secondFactorEnabled': true,
	'user.secondFactorDisabled': true,
	'user.recoveryCodesRegenerated': true,
	'user.recoveryCodeUsed': true,
	'user.newDeviceSignedIn': true,
	'user.avatarChanged': true,
	'user.avatarRemoved': true,
	'user.socialLinked': true,
	'user.socialUnlinked': true,
	'user.passkeyAdded': true,
	'user.passkeyRemoved': true,
	'user.passkeyCloneSuspected': true,
	'user.apiKeyCreated': true,
	'user.apiKeyRevoked': true,
	'user.deleted': true,
} as const satisfies Record<UserEventType, true>;

export const USER_EVENT_TYPES = Object.keys(
	EVENT_TYPES,
) as readonly UserEventType[];

export function isUserEventType(value: unknown): value is UserEventType {
	return typeof value === 'string' && Object.hasOwn(EVENT_TYPES, value);
}
