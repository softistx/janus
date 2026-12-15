import type { UserEvent, UserEventType } from '@softistx/janus';

/**
 * Every user event type, once: `satisfies` fails to compile the day
 * `@softistx/janus` adds another, so neither `webhooks()` nor `verifyWebhook`
 * can go on refusing it unnoticed.
 */
const EVENT_TYPES = {
	'user.created': true,
	'user.emailVerified': true,
	'user.phoneVerified': true,
	'user.passwordReset': true,
	'user.passwordChanged': true,
	'user.emailChanged': true,
	'user.phoneChanged': true,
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
	'user.credentialsCopied': true,
	'user.deleted': true,
} as const satisfies Record<UserEventType, true>;

export const USER_EVENT_TYPES = Object.keys(
	EVENT_TYPES,
) as readonly UserEventType[];

export function isUserEventType(value: unknown): value is UserEventType {
	return typeof value === 'string' && Object.hasOwn(EVENT_TYPES, value);
}

/**
 * An event of any kind — an order, an invoice, an OAuth grant — in the
 * Standard Webhooks shape: what a webhook carries is `data`, and `id` is the
 * `webhook-id` header. `data` is a JSON object, the one a receiver reads.
 */
export interface WebhookEvent<
	T extends string = string,
	D extends object = Record<string, unknown>,
> {
	readonly id: string;
	readonly type: T;
	readonly occurredAt: Date;
	readonly data: D;
}

/** What `webhooks()` sends: a janus user event, or a `WebhookEvent` of any type. */
export type SendableEvent = UserEvent | WebhookEvent;

/** Whether an event is a generic one: the only kind that carries `data`. */
export function isWebhookEvent(event: SendableEvent): event is WebhookEvent {
	return typeof event === 'object' && event !== null && 'data' in event;
}
