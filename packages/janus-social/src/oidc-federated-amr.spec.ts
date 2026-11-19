import { afterAll, beforeEach, describe, expect, test } from 'bun:test';
import { startFake } from '../test/fake-provider';
import {
	approved,
	FLOW,
	type OidcServer,
	serveOidc,
} from '../test/oidc-server';
import { oidcStepUp } from './oidc-step-up';

const ISSUER = 'https://login.idp.test';
const fake = startFake();
afterAll(() => fake.close());

let idp: OidcServer;
beforeEach(() => {
	idp = serveOidc(fake, {
		host: 'login.idp.test',
		issuer: ISSUER,
		clientId: 'c',
	});
});

const federatedAmr = { acr: { 'urn:example:mfa': ['mfa'] } };
const make = () =>
	oidcStepUp({
		issuer: ISSUER,
		clientId: 'c',
		clientSecret: 's',
		redirectUri: 'https://app.example.test/cb',
		fetch: fake.fetch,
		federatedAmr,
	});

describe('oidcStepUp: federatedAmr', () => {
	test('hands the mapping to the core', () => {
		expect(make().federatedAmr).toEqual(federatedAmr);
	});

	test('reports the ID token amr and acr on the identity', async () => {
		idp.claims = { acr: 'urn:example:mfa', amr: ['pwd', 'otp'] };
		const identity = await make().exchange({ callback: approved(), ...FLOW });
		expect(identity.acr).toBe('urn:example:mfa');
		expect(identity.amr).toEqual(['pwd', 'otp']);
	});

	test('leaves a malformed amr claim out', async () => {
		idp.claims = { amr: 'otp' };
		const identity = await make().exchange({ callback: approved(), ...FLOW });
		expect(identity.amr).toBeUndefined();
	});
});
