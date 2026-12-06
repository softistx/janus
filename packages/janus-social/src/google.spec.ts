import { afterAll, beforeEach, describe, expect, test } from 'bun:test';
import { SocialError } from '@softistx/janus';
import { startFake } from '../test/fake-provider';
import {
	approved,
	FLOW,
	type OidcServer,
	rejection,
	serveOidc,
} from '../test/oidc-server';
import { google } from './google';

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

	test('carries given name, family name and locale, with and without the claims', async () => {
		idp.claims = { given_name: 'Ada', family_name: 'Lovelace', locale: 'fr' };
		const withClaims = await provider().exchange({
			callback: approved(),
			...FLOW,
		});
		expect(withClaims).toMatchObject({
			givenName: 'Ada',
			familyName: 'Lovelace',
			locale: 'fr',
		});
		idp.claims = {
			given_name: undefined,
			family_name: undefined,
			locale: undefined,
		};
		const without = await provider().exchange({
			callback: approved(),
			...FLOW,
		});
		expect('givenName' in without).toBe(false);
		expect('familyName' in without).toBe(false);
		expect('locale' in without).toBe(false);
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

	test('normalises a mixed-case hostedDomain', async () => {
		const url = await provider('Example.TEST').authorizationUrl(FLOW);
		expect(url.searchParams.get('hd')).toBe('example.test');
		idp.claims = { hd: 'example.test' };
		const ok = await provider('Example.TEST').exchange({
			callback: approved(),
			...FLOW,
		});
		expect(ok.accountId).toBe('account-1');
	});

	test('refuses credentials it cannot use', () => {
		expect(() => google({ ...credentials, clientId: '' })).toThrow(TypeError);
		expect(() => google({ ...credentials, hostedDomain: '' })).toThrow(
			TypeError,
		);
		expect(() => google({ ...credentials, hostedDomain: 'acme' })).toThrow(
			'"hostedDomain" must be a domain',
		);
	});
});
