// Every provider behind an exported value whose type is inferred: a
// declaration build must be able to name each one through
// `@softistx/janus-social` and `@softistx/janus` alone (TS2883 otherwise).
import type { SocialProvider } from '@softistx/janus';
import {
	clavixProvider,
	createMemoryConnections,
	github,
	google,
	microsoft,
	oauth2Provider,
	oidcConnections,
	oidcProvider,
} from '@softistx/janus-social';

const credentials = {
	clientId: 'id',
	clientSecret: 'secret',
	redirectUri: 'https://app.example.test/callback',
};

export const providers = {
	google: google(credentials),
	github: github(credentials),
	microsoft: microsoft(credentials),
	oidc: oidcProvider({ ...credentials, issuer: 'https://idp.example.test' }),
	clavix: clavixProvider({
		issuer: 'https://idp.example.test',
		clientId: 'id',
		clientSecretFile: '/run/secrets/clavix',
		redirectUri: credentials.redirectUri,
	}),
	custom: oauth2Provider({
		...credentials,
		authorizationEndpoint: 'https://idp.example.test/authorize',
		tokenEndpoint: 'https://idp.example.test/token',
		scopes: ['profile'],
		identity: async () => ({
			accountId: 'x',
			email: null,
			emailVerified: false,
		}),
	}),
};

export const asProvider: SocialProvider = providers.google;

// The facade behind an exported value: its option and result types must be nameable.
export const connections = oidcConnections({
	source: createMemoryConnections([]),
	redirectUri: credentials.redirectUri,
});
