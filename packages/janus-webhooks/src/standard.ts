import { type HeadersLike, header } from './payload';
import { keyOf, signedBy } from './signature';

export interface VerifyStandardWebhookOptions {
	/** Every secret is tried, so a rotation drops none: `whsec_<base64>`, 24 to 64 bytes. */
	readonly secrets: readonly [string, ...string[]];
	readonly headers: HeadersLike;
	/** The body **as received**, before any parsing: the signature covers its bytes. */
	readonly body: string;
	/** How far `webhook-timestamp` may be from now, in milliseconds. `300000` (5 minutes) when absent. */
	readonly toleranceMs?: number;
	/** `new Date()` when absent. */
	readonly now?: Date;
}

/** A request any Standard Webhooks sender signed. */
export interface StandardWebhook {
	/** The `webhook-id` header: the key to handle a message once. */
	readonly id: string;
	/** The `webhook-timestamp` header, as an instant. */
	readonly timestamp: Date;
	/** The body, parsed as JSON. */
	readonly payload: unknown;
}

/**
 * The message a Standard Webhooks request carries, or `null` when the secrets
 * did not sign it: a missing header, a timestamp outside the tolerance (a
 * replay), a wrong signature, a body that is not JSON. Any sender of the
 * specification, whatever its payload; `verifyWebhook` is the same check for
 * janus user events. A replay inside the tolerance passes: keep the `id`s
 * already handled.
 */
export function verifyStandardWebhook(
	options: VerifyStandardWebhookOptions,
): StandardWebhook | null {
	const where = 'verifyStandardWebhook';
	const secrets: unknown = options?.secrets;
	if (!Array.isArray(secrets) || secrets.length === 0) {
		throw new TypeError(`${where}: pass the sender's secrets — at least one`);
	}
	const keys = secrets.map((secret) => keyOf(secret, where));
	const tolerance = options.toleranceMs ?? 300_000;
	if (!Number.isFinite(tolerance) || tolerance < 0) {
		throw new TypeError(
			`${where}: toleranceMs is a finite number of milliseconds, 0 or more`,
		);
	}
	const at: unknown = options.now ?? new Date();
	if (!(at instanceof Date) || Number.isNaN(at.getTime())) {
		throw new TypeError(`${where}: now is a valid Date`);
	}

	const id = header(options.headers, 'webhook-id');
	const stamp = header(options.headers, 'webhook-timestamp');
	const signature = header(options.headers, 'webhook-signature');
	if (id === null || stamp === null || signature === null) return null;
	if (!/^\d{1,12}$/.test(stamp)) return null;
	const timestamp = Number(stamp);
	if (Math.abs(at.getTime() - timestamp * 1000) > tolerance) return null;
	if (!signedBy(keys, signature, id, timestamp, options.body)) return null;

	let payload: unknown;
	try {
		payload = JSON.parse(options.body);
	} catch {
		return null;
	}
	return Object.freeze({
		id,
		timestamp: new Date(timestamp * 1000),
		payload,
	});
}
