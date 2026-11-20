/** Shared setup of the `social.unverifiedHolder` specs. No case lives here. */

import { bearer } from '../../../test/auth';
import { ada, password, type social } from '../../../test/social';

type Harness = ReturnType<typeof social>;

/**
 * Somebody who is not `ada` signs up with her address and a password of their
 * own, and never proves the address: an unverified holder, with a live session.
 */
export async function squatted(harness: Harness) {
	const { user, token } = await harness.auth.signUp({ ...ada, password });
	const current = await harness.auth.authenticate(bearer(token));
	if (current === null) throw new Error('expected a session');
	harness.received.length = 0;
	return { ...harness, user, token, current };
}
