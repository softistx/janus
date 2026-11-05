import { afterAll, beforeEach, describe, expect, test } from 'bun:test';
import { SocialError } from '@softistx/janus';
import { startFake } from './fake-provider.fixtures';
import { google } from './google';
import {
	approved,
	FLOW,
	type OidcServer,
	rejection,
	serveOidc,
} from './oidc-server.fixtures';

const credentials = {
	clientId: 'google-client',
	clientSecret: 'google-secret',
	redirectUri: 'https://app.example.test/auth/google/callback',
};

const fake = startFake();
afterAll(() => fake.close());

let idp: OidcServer;
beforeEach(() => {
	fake.calls.length = 0;
	idp = serveOidc(fake, {
		host: 'accounts.google.com',
		issuer: 'https://accounts.google.com',
		clientId: 'google-client',
	});
});

const provider = (hostedDomain?: string) =>
	google({
		...credentials,
		fetch: fake.fetch,
		...(hostedDomain === undefined ? {} : { hostedDomain }),
	});

describe('google', () => {
	test('sends the visitor to Google with the e-mail scopes', async () => {
		const url = await provider().authorizationUrl(FLOW);
		expect(url.origin + url.pathname).toBe(
			'https://accounts.google.com/authorize',
		);
		expect(url.searchParams.get('scope')).toBe('openid email profile');
		expect(url.searchParams.has('hd')).toBe(false);
	});

	test('takes email_verified from the ID token', async () => {
		const verified = await provider().exchange({
			callback: approved(),
			...FLOW,
		});
		expect(verified.emailVerified).toBe(true);
		idp.claims = { email_verified: false };
		const unverified = await provider().exchange({
			callback: approved(),
			...FLOW,
		});
		expect(unverified.emailVerified).toBe(false);
	});

	test('asks for a hosted domain and holds the ID token to it', async () => {
		const url = await provider('example.test').authorizationUrl(FLOW);
		expect(url.searchParams.get('hd')).toBe('example.test');

		idp.claims = { hd: 'example.test' };
		const ok = await provider('example.test').exchange({
			callback: approved(),
			...FLOW,
		});
		expect(ok.accountId).toBe('account-1');

		idp.claims = { hd: 'other.test' };
		const wrong = await rejection(
			provider('example.test').exchange({ callback: approved(), ...FLOW }),
		);
		expect(wrong).toBeInstanceOf(SocialError);
		expect((wrong as SocialError).reason).toBe('refused');

		idp.claims = { hd: undefined };
		const missing = await rejection(
			provider('example.test').exchange({ callback: approved(), ...FLOW }),
		);
		expect((missing as SocialError).code).toBe('PROVIDER_ERROR');
	});

	test('refuses credentials it cannot use', () => {
		expect(() => google({ ...credentials, clientId: '' })).toThrow(TypeError);
		expect(() => google({ ...credentials, hostedDomain: '' })).toThrow(
			TypeError,
		);
	});
});
