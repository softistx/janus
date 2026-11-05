/** What the OpenID Connect specs share: the fake, a server on it, and the provider under test. */

import { afterAll, beforeEach, expect } from 'bun:test';
import { SocialError } from '@softistx/janus';
import { startFake } from '../test/fake-provider';
import { type OidcServer, rejection, serveOidc } from '../test/oidc-server';
import { oidcProvider } from './oidc';

export const HOST = 'idp.example.test';
export const ISSUER = `https://${HOST}`;
export const credentials = {
	clientId: 'client-1',
	clientSecret: 'secret-1',
	redirectUri: 'https://app.example.test/callback',
};

/** Starts one fake for the spec file that calls it, with a fresh server before each case. */
export function useOidcFake() {
	const fake = startFake();
	afterAll(() => fake.close());

	const state = {} as { idp: OidcServer };
	beforeEach(() => {
		fake.offline = false;
		fake.calls.length = 0;
		state.idp = serveOidc(fake, {
			host: HOST,
			issuer: ISSUER,
			clientId: 'client-1',
		});
	});

	function provider(extra: Partial<Parameters<typeof oidcProvider>[0]> = {}) {
		return oidcProvider({
			...credentials,
			issuer: ISSUER,
			fetch: fake.fetch,
			...extra,
		});
	}

	/** The reason a failed exchange carries, after checking it is a PROVIDER_ERROR. */
	async function reasonOf(run: Promise<unknown>): Promise<string | undefined> {
		const error = await rejection(run);
		expect(error).toBeInstanceOf(SocialError);
		expect((error as SocialError).code).toBe('PROVIDER_ERROR');
		return (error as SocialError).reason;
	}

	return { fake, state, provider, reasonOf };
}
