/** The pushed authorization request specs' shared setup. Specs only: no case lives here. */

import {
	clientId,
	confidentialId,
	confidentialSecret,
	query,
	setup,
} from '../../test/flow';

/** A server with PAR on (`overrides` change any option), ready. */
export async function parSetup(overrides: Parameters<typeof setup>[0] = {}) {
	const env = setup({ pushedAuthorizationRequests: {}, ...overrides });
	await env.ready;
	return env;
}

/** The `/par` body of a public client: a valid request plus its `client_id`. */
export const pushBody = (
	overrides: Readonly<Record<string, string | undefined>> = {},
) => query({ client_id: clientId, ...overrides });

/** The decoded Basic credentials of the confidential client. */
export const confidentialCredentials = {
	clientId: confidentialId,
	clientSecret: confidentialSecret,
};
