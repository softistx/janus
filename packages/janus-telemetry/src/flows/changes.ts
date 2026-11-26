import type { Outcome } from '../traced';
import type { Call } from './call';
import { events, log } from './events';
import { userFields } from './fields';

/** The names `update`'s patch gives the e-mail and the phone, the field names janus defaults to. */
const EMAIL_FIELD = 'email';
const PHONE_FIELD = 'phone';

/** Whether `update`'s patch (its second argument) names `field`. */
function patchNames(call: Call, field: string): boolean {
	const patch = call.args[1];
	return (
		typeof patch === 'object' &&
		patch !== null &&
		(patch as Record<string, unknown>)[field] !== undefined
	);
}

/**
 * What the flows that move an e-mail or a phone number write: the move and
 * its proof, never the former or the new value.
 */
export const CHANGES_WRITTEN: Readonly<
	Record<string, (call: Call, outcome: Outcome) => void>
> = {
	// One event, not two: the move is the proof; no address is written.
	'changeEmail.confirm': (call, outcome) => {
		if (outcome.ok) {
			log.info(
				events.emailChanged({
					...userFields(call, outcome.value),
					'janus.email.proved': true,
				}),
			);
		}
	},
	// The proof of a number from the account: the move and the proof in one
	// (or, for the number already held, its proof alone). Telemetry cannot tell
	// the two apart, so both write `proved: true`, as `changeEmail.confirm` does.
	'changePhone.confirm': (call, outcome) => {
		if (outcome.ok) {
			log.info(
				events.phoneChanged({
					...userFields(call, outcome.value),
					'janus.phone.proved': true,
				}),
			);
		}
	},
	// Moved without proof, whatever the application decided to trust. Read
	// from the patch: it names the `email` or `phone` field (the default
	// names; telemetry does not know a renamed one), even when the value turns
	// out unchanged.
	update: (call, outcome) => {
		if (!outcome.ok) return;
		if (patchNames(call, EMAIL_FIELD)) {
			log.info(
				events.emailChanged({
					...userFields(call, outcome.value),
					'janus.email.proved': false,
				}),
			);
		}
		if (patchNames(call, PHONE_FIELD)) {
			log.info(
				events.phoneChanged({
					...userFields(call, outcome.value),
					'janus.phone.proved': false,
				}),
			);
		}
	},
};
