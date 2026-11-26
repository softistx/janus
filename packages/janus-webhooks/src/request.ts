import type { UserEvent, UserEventType } from '@softistx/janus';
import {
	isUserEventType,
	isWebhookEvent,
	type SendableEvent,
	USER_EVENT_TYPES,
	type WebhookEvent,
} from './event-types';
import { bodyOf } from './payload';
import { keyOf, sign } from './signature';

/** Where events are sent, and what they are signed with. */
export interface WebhookEndpoint<T extends string = UserEventType> {
	/** `https://`, or `http://` to `localhost` for development. */
	readonly url: string;
	/**
	 * Every request is signed with each: to rotate, add the new secret, let
	 * the receiver accept it, then remove the old one.
	 */
	readonly secrets: readonly [string, ...string[]];
	/** The event types this endpoint receives. Every type when absent. */
	readonly types?: readonly T[];
	/**
	 * `true` pauses the endpoint: nothing is sent to it, and a delivery
	 * waiting for it is given up as `endpointRemoved`. Meant for an endpoint
	 * the `endpoints(event)` resolver returns, which a tenant may switch off
	 * or an application disable after repeated failures.
	 */
	readonly disabled?: boolean;
	/**
	 * What a queue knows the endpoint by: 1 to 64 letters, digits, `.`, `_`
	 * or `-`. Absent, a hash of the URL with a `queue`, and the endpoint's
	 * position in `endpoints` without one. Set it before changing the URL of
	 * an endpoint whose deliveries wait in a queue: a new URL is a new hash,
	 * and what waited for the old one is given up as `endpointRemoved`.
	 */
	readonly id?: string;
}

/** An endpoint, checked once when `webhooks()` is called. */
export interface Target {
	/** The endpoint's id: what a `Delivery` names. */
	readonly endpoint: string;
	/**
	 * What the queue holds its deliveries under: the id with a queue of the
	 * caller's, the position in `endpoints` without one.
	 */
	readonly key: string;
	readonly url: string;
	/** What a warning names: never the path or query, which may hold a token. */
	readonly origin: string;
	readonly keys: readonly Buffer[];
	readonly types: ReadonlySet<string> | null;
	readonly disabled: boolean;
}

/** What an attempt that failed got: a status, or the failure's name. */
export interface Failure {
	/**
	 * The last attempt's response status, or `null` when it had none — or
	 * when no attempt was made.
	 */
	readonly status: number | null;
	/** The last failure's name — `TimeoutError`, `TypeError` — or `null`. */
	readonly error: string | null;
}

const LOCAL = new Set(['localhost', '127.0.0.1', '[::1]']);

/** What an endpoint's id may hold: nothing a warning would leak, no URL. */
const ID = /^[A-Za-z0-9._-]{1,64}$/;

/**
 * The endpoint checked, or a wiring refusal. `idOf` names it when it has no
 * `id` of its own, from its URL as `new URL()` writes it.
 */
export function targetOf(
	endpoint: WebhookEndpoint<string>,
	where: string,
	idOf: (href: string) => string,
): Target {
	let url: URL;
	try {
		url = new URL(endpoint?.url);
	} catch {
		throw new TypeError(`${where}: an endpoint's url is not a URL`);
	}
	if (
		url.protocol !== 'https:' &&
		!(url.protocol === 'http:' && LOCAL.has(url.hostname))
	) {
		throw new TypeError(
			`${where}: an endpoint's url must be https:// — http:// only to localhost`,
		);
	}
	const secrets: unknown = endpoint.secrets;
	if (!Array.isArray(secrets) || secrets.length === 0) {
		throw new TypeError(`${where}: an endpoint needs at least one secret`);
	}
	const types: unknown = endpoint.types;
	if (
		types !== undefined &&
		(!Array.isArray(types) ||
			!types.every((one) => typeof one === 'string' && one !== ''))
	) {
		throw new TypeError(
			`${where}: an endpoint's types are a list of event type names, such as ${USER_EVENT_TYPES.slice(0, 2).join(', ')}`,
		);
	}
	const disabled: unknown = endpoint.disabled;
	if (disabled !== undefined && typeof disabled !== 'boolean') {
		throw new TypeError(`${where}: an endpoint's disabled is true or false`);
	}
	const id: unknown = endpoint.id;
	if (id !== undefined && (typeof id !== 'string' || !ID.test(id))) {
		throw new TypeError(
			`${where}: an endpoint's id is 1 to 64 letters, digits, '.', '_' or '-'`,
		);
	}
	return {
		endpoint: id ?? idOf(url.href),
		key: id ?? idOf(url.href),
		url: url.href,
		origin: url.origin,
		keys: secrets.map((secret) => keyOf(secret, where)),
		types: types === undefined ? null : new Set(types as string[]),
		disabled: disabled === true,
	};
}

/** What `webhook-id` may hold: printable ASCII, no space — a header value. */
const WEBHOOK_ID = /^[\x21-\x7e]{1,256}$/;

/**
 * The body of an event, or a `TypeError`: an event rebuilt by hand that is
 * not one — a type janus never sends, a missing id, an `occurredAt` that is
 * not a date — is the caller's mistake, never a failure worth a retry: every
 * receiver would refuse it.
 *
 * An event with a `data` is a `WebhookEvent`, of any type; one without is a
 * janus `UserEvent`, whose type is one of janus's.
 */
export function bodyFor(event: SendableEvent, where: string): string {
	if (isWebhookEvent(event)) return bodyOfWebhookEvent(event, where);
	const { id, type, userId, userType } = (event ?? {}) as Partial<UserEvent>;
	if (
		!isUserEventType(type) ||
		typeof id !== 'string' ||
		typeof userId !== 'string' ||
		typeof userType !== 'string'
	) {
		throw new TypeError(
			`${where}: the listener takes a user event — an id, one of ${USER_EVENT_TYPES.join(', ')}, a userId and a userType — or an event with a type, an id, an occurredAt and a data`,
		);
	}
	const at: unknown = event.occurredAt;
	if (!(at instanceof Date) || Number.isNaN(at.getTime())) {
		throw new TypeError(`${where}: an event's occurredAt is a valid Date`);
	}
	return bodyOf(event);
}

/** The body of a generic event, or a `TypeError` naming what is wrong. */
function bodyOfWebhookEvent(event: WebhookEvent, where: string): string {
	const { id, type, data } = event as Partial<WebhookEvent>;
	if (typeof id !== 'string' || !WEBHOOK_ID.test(id)) {
		throw new TypeError(
			`${where}: an event's id is 1 to 256 printable characters, no space — it is the webhook-id header`,
		);
	}
	if (typeof type !== 'string' || type === '') {
		throw new TypeError(
			`${where}: an event's type is a name, such as order.created`,
		);
	}
	if (
		!(event.occurredAt instanceof Date) ||
		Number.isNaN(event.occurredAt.getTime())
	) {
		throw new TypeError(`${where}: an event's occurredAt is a valid Date`);
	}
	if (typeof data !== 'object' || data === null || Array.isArray(data)) {
		throw new TypeError(`${where}: an event's data is an object`);
	}
	try {
		return bodyOf(event);
	} catch {
		throw new TypeError(
			`${where}: an event's data is JSON — no BigInt, no cycle`,
		);
	}
}

/**
 * What a webhook keeps of an event: the user named by id and, on the two
 * social events, the `provider` — nothing else. `formerEmail`, on `user.emailChanged`, `formerPhone`, on `user.phoneChanged`, and `sessionId`, on
 * `user.newDeviceSignedIn`, and `formerAvatarId`, on the two avatar events, `first`, on
 * `user.passwordChanged`, and `passkey` (credential id and name), on the three passkey events,
 * stay in the process that wrote them — past here
 * they would sit in the queue, in every endpoint's logs and in
 * `onGivingUp`'s reports.
 *
 * A generic event is kept whole, as the JSON it sends: what the queue holds,
 * and what `endpoints(event)` and the reports see, is what the receiver gets.
 */
export function deliverable<E extends SendableEvent>(event: E): E {
	if (isWebhookEvent(event)) {
		const { id, type, occurredAt, data } = event;
		return Object.freeze({
			id,
			type,
			occurredAt: new Date(occurredAt.getTime()),
			data: JSON.parse(JSON.stringify(data)) as WebhookEvent['data'],
		}) as unknown as E;
	}
	const { id, type, occurredAt, userId, userType, provider } = event;
	const kept = { id, type, occurredAt, userId, userType };
	return (
		(type === 'user.socialLinked' || type === 'user.socialUnlinked') &&
		typeof provider === 'string'
			? { ...kept, provider }
			: kept
	) as E;
}

/** What one request came to: the failure if any, the status it got, how long it took. */
export interface Outcome {
	/** `null` when the attempt succeeded — a `2xx`, and nothing else. */
	readonly failed: Failure | null;
	/** The response's status; `null` when there was none. */
	readonly status: number | null;
	readonly durationMs: number;
}

/**
 * One attempt: the body signed and posted, and what it came to. It never
 * rejects.
 */
export async function post(
	target: Target,
	event: SendableEvent,
	body: string,
	send: typeof fetch,
	timeoutMs: number,
): Promise<Outcome> {
	const started = performance.now();
	const outcome = (failed: Failure | null, status: number | null): Outcome => ({
		failed,
		status,
		durationMs: Math.round(performance.now() - started),
	});
	try {
		// Signed at each attempt: a retry hours later is not a replay.
		const timestamp = Math.floor(Date.now() / 1000);
		const signature = target.keys
			.map((key) => sign(key, event.id, timestamp, body))
			.join(' ');
		const response = await send(target.url, {
			method: 'POST',
			body,
			redirect: 'manual',
			signal: AbortSignal.timeout(timeoutMs),
			headers: {
				'content-type': 'application/json',
				'webhook-id': event.id,
				'webhook-timestamp': String(timestamp),
				'webhook-signature': signature,
			},
		});
		// Read nothing of the answer, and let a body that will not close
		// cost nothing: the status is the whole answer.
		void response.body?.cancel().catch(() => undefined);
		return outcome(
			response.status >= 200 && response.status < 300
				? null
				: { status: response.status, error: null },
			response.status,
		);
	} catch (failure) {
		return outcome(
			{
				status: null,
				error: failure instanceof Error ? failure.name : typeof failure,
			},
			null,
		);
	}
}
