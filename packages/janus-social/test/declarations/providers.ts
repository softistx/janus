// Every provider behind an exported value whose type is inferred: a
// declaration build must be able to name each one through
// `@softistx/janus-social` and `@softistx/janus` alone (TS2883 otherwise).
import type { SocialProvider } from '@softistx/janus';
import {
	github,
	google,
	microsoft,
	oauth2Provider,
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
