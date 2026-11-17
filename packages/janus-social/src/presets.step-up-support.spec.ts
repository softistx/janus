import { describe, expect, test } from 'bun:test';
import { clavix } from './clavix';
import { github } from './github';
import { google } from './google';
import { microsoft } from './microsoft';
import { oauth2Provider } from './oauth2';
import { oidcProvider } from './oidc';
import { oidcStepUp } from './oidc-step-up';

const credentials = {
	clientId: 'client-1',
	clientSecret: 'secret-1',
	redirectUri: 'https://app.example.test/callback',
};
const issuer = 'https://idp.example.test';

describe('which presets support a per-request step-up', () => {
	test('oidcProvider, oidcStepUp and its clavix alias do', () => {
		expect(oidcProvider({ ...credentials, issuer }).supportsStepUp).toBe(true);
		expect(oidcStepUp({ ...credentials, issuer }).supportsStepUp).toBe(true);
		expect(clavix({ ...credentials, issuer }).supportsStepUp).toBe(true);
	});

	test('google and microsoft say no: they do not honour acr_values', () => {
		expect(google(credentials).supportsStepUp).toBe(false);
		expect(microsoft(credentials).supportsStepUp).toBe(false);
	});

	test('github and oauth2Provider say nothing, which the core reads as no', () => {
		expect(github(credentials).supportsStepUp).not.toBe(true);
		expect(
			oauth2Provider({
				...credentials,
				authorizationEndpoint: 'https://idp.example.test/authorize',
				tokenEndpoint: 'https://idp.example.test/token',
				scopes: ['profile'],
				identity: async () => ({
					accountId: 'a',
					email: null,
					emailVerified: false,
				}),
			}).supportsStepUp,
		).not.toBe(true);
	});
});
