/** What the Microsoft specs share: the fake, a server on it, and the provider under test. */

import { afterAll, beforeEach, expect } from 'bun:test';
import { SocialError } from '@softistx/janus';
import { startFake } from '../test/fake-provider';
import { type OidcServer, rejection, serveOidc } from '../test/oidc-server';
import { microsoft } from './microsoft';

export const HOST = 'login.microsoftonline.com';
export const TENANT = '72f988bf-86f1-41af-91ab-2d7cd011db47';
export const credentials = {
	clientId: 'ms-client',
	clientSecret: 'ms-secret',
	redirectUri: 'https://app.example.test/auth/microsoft/callback',
};

/**
 * Starts one fake for the spec file that calls it, with a fresh server before each case.
 * `tenants` are further tenant names (a domain) whose token endpoint the server answers
 * itself, as `common`'s: no request of the fake's to the fake from inside a handler.
 */
export function useMicrosoftFake(tenants: readonly string[] = []) {
	const fake = startFake();
	afterAll(() => fake.close());

	const state = {} as { idp: OidcServer };

	/** An account of `tid`, whose ID token names that tenant in `iss`, as Microsoft's does. */
	function account(tid: string, more: Record<string, unknown> = {}) {
		state.idp.claims = {
			iss: `https://login.microsoftonline.com/${tid}/v2.0`,
			tid,
			xms_edov: true,
			...more,
		};
	}

	beforeEach(() => {
		fake.calls.length = 0;
		state.idp = serveOidc(fake, {
			host: HOST,
			issuer: `https://${HOST}/{tenantid}/v2.0`,
			clientId: 'ms-client',
			discovery: false,
			tokenPath: [
				'common',
				'organizations',
				'consumers',
				TENANT,
				...tenants,
			].map((tenant) => `/${tenant}/oauth2/v2.0/token`),
		});
	});

	const provider = (tenant?: string) =>
		microsoft({
			...credentials,
			fetch: fake.fetch,
			...(tenant === undefined ? {} : { tenant }),
		});

	async function reasonOf(run: Promise<unknown>) {
		const error = await rejection(run);
		expect(error).toBeInstanceOf(SocialError);
		return (error as SocialError).reason;
	}

	return { fake, state, account, provider, reasonOf };
}
