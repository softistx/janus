/** Lazy, cached OpenID Connect discovery. */

import * as oauth from 'oauth4webapi';
import { inStep } from './failure';
import type { transport } from './transport';

/**
 * Reads the provider's discovery document on first use and keeps it. **A
 * failure is not kept**: the next call asks again, so a provider that was
 * down at the first sign-in does not take the application down with it.
 * Concurrent first calls share one request.
 */
export function discover(
	issuer: string,
	http: ReturnType<typeof transport>,
): () => Promise<oauth.AuthorizationServer> {
	let found: Promise<oauth.AuthorizationServer> | undefined;
	return () => {
		if (found === undefined) {
			const url = new URL(issuer);
			const attempt = inStep('discovery', async () =>
				oauth.processDiscoveryResponse(
					url,
					await oauth.discoveryRequest(url, { algorithm: 'oidc', ...http }),
				),
			);
			found = attempt;
			attempt.catch(() => {
				if (found === attempt) found = undefined;
			});
		}
		return found;
	};
}
