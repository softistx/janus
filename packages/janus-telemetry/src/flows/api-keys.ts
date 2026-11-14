import { type Fields, fieldsOf, idOf, type Outcome } from '../traced';
import type { Call } from './call';
import { events, log } from './events';
import { userFields } from './fields';

/** The span attribute that says how a request was authenticated. */
export const AUTH_VIA = 'janus.auth.via';

/** The span and event field that names a key: its id, which is not a secret. */
export const API_KEY_ID = 'janus.apiKey.id';

/** The event field of how many keys one call revoked. */
export const API_KEY_COUNT = 'janus.apiKey.count';

function apiKeyIdIn(value: unknown): string | undefined {
	if (typeof value !== 'object' || value === null) return undefined;
	return 'apiKey' in value ? idOf(value.apiKey) : undefined;
}

/**
 * What a span learns from an answer that involves a key: `authenticate`
 * answering a key's principal sets the way (`apiKey`) and the key's id;
 * `apiKeys.create` sets the id of the key it made. **Never the token, the
 * secret, its hash or the hint**: the id alone, which names the key and opens
 * nothing.
 */
export function apiKeySpanFields(call: Call, value: unknown): Fields {
	if (typeof value !== 'object' || value === null) return {};
	if ('via' in value && value.via === 'apiKey') {
		return fieldsOf({ [AUTH_VIA]: 'apiKey', [API_KEY_ID]: apiKeyIdIn(value) });
	}
	return call.flow === 'apiKeys.create'
		? fieldsOf({ [API_KEY_ID]: apiKeyIdIn(value) })
		: {};
}

/** The user a revoke was called for: the `owner` option, when it gave one. */
function ownerFields(call: Call, options: unknown): Fields {
	const owner =
		typeof options === 'object' && options !== null && 'owner' in options
			? options.owner
			: undefined;
	return fieldsOf({
		'janus.user.type': call.userType,
		'user.id': idOf(owner),
	});
}

/** A bulk revoke's event: the user it was called for, and how many keys it ended. */
function revokedMany(call: Call, outcome: Outcome): void {
	if (outcome.ok && typeof outcome.value === 'number' && outcome.value > 0) {
		log.info(
			events.apiKeyRevoked({
				...fieldsOf({
					'janus.user.type': call.userType,
					'user.id': idOf(call.args[0]),
				}),
				[API_KEY_COUNT]: outcome.value,
			}),
		);
	}
}

/**
 * What the API key flows write. Never a token, a secret, a hash, a hint, a
 * name, a scope or a bound object: user types, user ids, key ids and a count.
 */
export const API_KEYS_WRITTEN: Readonly<
	Record<string, (call: Call, outcome: Outcome) => void>
> = {
	'apiKeys.create': (call, outcome) => {
		if (outcome.ok) {
			log.info(
				events.apiKeyCreated({
					...userFields(call, call.args[0]),
					...fieldsOf({ [API_KEY_ID]: apiKeyIdIn(outcome.value) }),
				}),
			);
		}
	},
	// Named for the call, not the write: `count` is the keys the call was asked
	// to revoke, 1. The answer is void, so a repeat `revoke` of the same key
	// writes 1 again, where the user event of `@softistx/janus` is sent only
	// for a key this call ended.
	'apiKeys.revoke': (call, outcome) => {
		if (outcome.ok) {
			log.info(
				events.apiKeyRevoked({
					...ownerFields(call, call.args[1]),
					...fieldsOf({ [API_KEY_ID]: idOf(call.args[0]) }),
					[API_KEY_COUNT]: 1,
				}),
			);
		}
	},
	'apiKeys.revokeAll': revokedMany,
	'apiKeys.revokeAllBound': revokedMany,
};
