import type { Outcome } from '../traced';
import { type Fields, fieldsOf, idOf } from '../traced';
import type { Call } from './call';
import { events, log } from './events';
import {
	secondFactorFields,
	signedInFields,
	statusOf,
	userFields,
} from './fields';

/** The span attribute and event field that name the provider: the application's own name for it. */
export const PROVIDER = 'janus.social.provider';

function providerIn(value: unknown): string | undefined {
	if (typeof value !== 'object' || value === null) return undefined;
	const provider: unknown = (value as { provider?: unknown }).provider;
	return typeof provider === 'string' ? provider : undefined;
}

/**
 * The provider a social call concerned, when the answer or the call says: the
 * `provider` the options or the link name once the call answered, the `link`
 * of a completed link, the one a refusal carries. A provider the user typed
 * that the type does not configure (`SOCIAL_PROVIDER_UNKNOWN`) is never
 * repeated: it is not the application's name for anything. Never an account id.
 */
export function providerOf(call: Call, outcome: Outcome): string | undefined {
	if (!outcome.ok) {
		return outcome.refusal.code === 'SOCIAL_PROVIDER_UNKNOWN'
			? undefined
			: outcome.refusal.provider;
	}
	if (call.flow === 'social.start') return providerIn(call.args[0]);
	if (call.flow === 'social.link') return providerIn(call.args[1]);
	if (call.flow === 'social.unlink') return providerIn(call.args[1]);
	const value = outcome.value;
	if (typeof value === 'object' && value !== null && 'link' in value) {
		return providerIn(value.link);
	}
	return providerIn(value);
}

/** A refused social sign-in: the user type, the code and the provider — nothing the error carries beyond. */
function refused(call: Call, outcome: Outcome & { ok: false }): Fields {
	return fieldsOf({
		'janus.user.type': outcome.refusal.userType ?? call.userType,
		'janus.refusal': outcome.refusal.code,
		[PROVIDER]: providerOf(call, outcome),
		'janus.signIn.social': true,
	});
}

/**
 * What the social flows write. Never an account id, an e-mail, a `returnTo`,
 * a callback URL, a flow, an authorization URL, a provider's `cause` or the
 * `userId` of a refused inactive user: user types, user ids, codes and the
 * provider's name only.
 */
export const SOCIAL_WRITTEN: Readonly<
	Record<string, (call: Call, outcome: Outcome) => void>
> = {
	'social.complete': (call, outcome) => {
		if (!outcome.ok) {
			log.warn(events.signInRefused(refused(call, outcome)));
			return;
		}
		const status = statusOf(outcome.value);
		if (status === 'linked') {
			log.info(
				events.socialLinked({
					...userFields(call, outcome.value),
					...fieldsOf({ [PROVIDER]: providerOf(call, outcome) }),
				}),
			);
		} else if (status === 'secondFactor') {
			log.info(
				events.secondFactorAsked({
					...secondFactorFields(call, outcome.value),
					...fieldsOf({ [PROVIDER]: providerOf(call, outcome) }),
					'janus.signIn.social': true,
				}),
			);
		} else {
			const value = outcome.value as {
				created?: unknown;
				linked?: unknown;
				replaced?: unknown;
			};
			log.info(
				events.socialSignedIn({
					...signedInFields(call, outcome.value),
					...fieldsOf({ [PROVIDER]: providerOf(call, outcome) }),
					'janus.social.created': value.created === true,
					'janus.social.linked': value.linked === true,
					'janus.social.replaced': value.replaced === true,
				}),
			);
		}
	},
	'social.unlink': (call, outcome) => {
		if (outcome.ok && outcome.value === true) {
			log.info(
				events.socialUnlinked(
					fieldsOf({
						'janus.user.type': call.userType,
						'user.id': idOf(call.args[0]),
						[PROVIDER]: providerOf(call, outcome),
					}),
				),
			);
		}
	},
};
