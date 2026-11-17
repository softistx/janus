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
import { oidcStepUp } from './oidc-step-up';
import type { OidcStepUpOptions } from './options';

const ISSUER = 'https://login.idp.test';
const credentials = {
	issuer: ISSUER,
	clientId: 'step-up-client',
	clientSecret: 'step-up-secret',
	redirectUri: 'https://app.example.test/auth/oidc/callback',
};

const fake = startFake();
afterAll(() => fake.close());

let idp: OidcServer;
beforeEach(() => {
	fake.calls.length = 0;
	idp = serveOidc(fake, {
		host: 'login.idp.test',
		issuer: ISSUER,
		clientId: 'step-up-client',
	});
});

const provider = (more: Partial<OidcStepUpOptions> = {}) =>
	oidcStepUp({ ...credentials, fetch: fake.fetch, ...more });

const signIn = (more: Partial<OidcStepUpOptions> = {}) =>
	provider(more).exchange({ callback: approved(), ...FLOW });

const now = () => Math.floor(Date.now() / 1000);

async function refused(run: Promise<unknown>) {
	const error = await rejection(run);
	expect(error).toBeInstanceOf(SocialError);
	expect((error as SocialError).code).toBe('SOCIAL_STEP_UP_UNMET');
}

describe('oidcStepUp', () => {
	test('sends the visitor to the tenant with no step-up by default', async () => {
		const url = await provider().authorizationUrl(FLOW);
		expect(url.origin + url.pathname).toBe('https://login.idp.test/authorize');
		expect(url.searchParams.get('scope')).toBe('openid email profile');
		expect(url.searchParams.has('acr_values')).toBe(false);
		expect(url.searchParams.has('max_age')).toBe(false);
	});

	test('signs in and takes email_verified from the ID token', async () => {
		const verified = await signIn();
		expect(verified.accountId).toBe('account-1');
		expect(verified.emailVerified).toBe(true);
		idp.claims = { email_verified: false };
		expect((await signIn()).emailVerified).toBe(false);
		idp.claims = { email_verified: undefined };
		expect((await signIn()).emailVerified).toBe(false);
	});

	test('refuses options it cannot use', () => {
		const bad = (more: Record<string, unknown>) =>
			oidcStepUp({ ...credentials, ...more } as OidcStepUpOptions);
		expect(() => bad({ issuer: 'http://login.idp.test' })).toThrow(
			'oidcStepUp: "issuer" must be an https URL',
		);
		expect(() => bad({ issuer: 'not a url' })).toThrow(TypeError);
		expect(() => bad({ issuer: undefined })).toThrow(TypeError);
		expect(() => bad({ clientId: '' })).toThrow(TypeError);
		expect(() => bad({ acrValues: [] })).toThrow(
			'oidcStepUp: "acrValues" must be a non-empty array',
		);
		expect(() => bad({ acrValues: ['a b'] })).toThrow(TypeError);
		expect(() => bad({ acrValues: 'mfa' })).toThrow(TypeError);
		for (const maxAge of [-1, 1.5, Number.NaN, '60'])
			expect(() => bad({ maxAge })).toThrow(
				'oidcStepUp: "maxAge" must be a non-negative integer',
			);
		expect(() => bad({ maxAge: 0 })).not.toThrow();
	});

	describe('acrValues', () => {
		const acrValues = ['urn:mfa', 'urn:hw'];

		test('are sent space-joined', async () => {
			const url = await provider({ acrValues }).authorizationUrl(FLOW);
			expect(url.searchParams.get('acr_values')).toBe('urn:mfa urn:hw');
			expect(url.searchParams.has('max_age')).toBe(false);
		});

		test('accept an acr that is listed', async () => {
			idp.claims = { acr: 'urn:hw' };
			expect((await signIn({ acrValues })).accountId).toBe('account-1');
		});

		test('refuse an acr that is not listed, or absent', async () => {
			idp.claims = { acr: 'urn:password' };
			await refused(signIn({ acrValues }));
			idp.claims = { acr: undefined };
			await refused(signIn({ acrValues }));
			idp.claims = { acr: 5 };
			await refused(signIn({ acrValues }));
		});

		test('are not checked when not set', async () => {
			idp.claims = { acr: 'anything' };
			expect((await signIn()).accountId).toBe('account-1');
		});
	});

	describe('maxAge', () => {
		test('is sent as max_age', async () => {
			const url = await provider({ maxAge: 300 }).authorizationUrl(FLOW);
			expect(url.searchParams.get('max_age')).toBe('300');
			expect(url.searchParams.has('acr_values')).toBe(false);
			const zero = await provider({ maxAge: 0 }).authorizationUrl(FLOW);
			expect(zero.searchParams.get('max_age')).toBe('0');
		});

		test('accepts a fresh auth_time', async () => {
			idp.claims = { auth_time: now() - 10 };
			expect((await signIn({ maxAge: 300 })).accountId).toBe('account-1');
		});

		test('compares in milliseconds, 60 s either way', async () => {
			const real = Date.now;
			const base = Math.floor(real() / 1000) * 1000 + 700;
			Date.now = () => base;
			try {
				const t = base / 1000;
				const ok = async (authTime: number, maxAge: number) => {
					idp.claims = { auth_time: authTime };
					expect((await signIn({ maxAge })).accountId).toBe('account-1');
				};
				await ok(t, 0);
				await ok(t - 60, 0);
				idp.claims = { auth_time: t - 60.001 };
				await refused(signIn({ maxAge: 0 }));
				await ok(t - 360, 300);
				idp.claims = { auth_time: t - 360.001 };
				await refused(signIn({ maxAge: 300 }));
				await ok(t + 60, 300);
				idp.claims = { auth_time: t + 60.001 };
				await refused(signIn({ maxAge: 300 }));
			} finally {
				Date.now = real;
			}
		});

		test('refuses a stale auth_time', async () => {
			idp.claims = { auth_time: now() - 3600 };
			await refused(signIn({ maxAge: 300 }));
		});

		test('refuses a missing or non-numeric auth_time', async () => {
			idp.claims = { auth_time: undefined };
			await refused(signIn({ maxAge: 300 }));
			// oauth4webapi itself rejects a string auth_time, before the step-up check.
			idp.claims = { auth_time: String(now()) };
			const error = await rejection(signIn({ maxAge: 300 }));
			expect((error as SocialError).code).toBe('PROVIDER_ERROR');
		});
	});

	test('holds both when both are set', async () => {
		const more = { acrValues: ['urn:mfa'], maxAge: 300 };
		const url = await provider(more).authorizationUrl(FLOW);
		expect(url.searchParams.get('acr_values')).toBe('urn:mfa');
		expect(url.searchParams.get('max_age')).toBe('300');
		idp.claims = { acr: 'urn:mfa', auth_time: now() };
		expect((await signIn(more)).accountId).toBe('account-1');
		idp.claims = { acr: 'urn:mfa', auth_time: now() - 3600 };
		await refused(signIn(more));
		idp.claims = { acr: 'urn:other', auth_time: now() };
		await refused(signIn(more));
	});
});
