/**
 * What `@softistx/janus-social` refuses at compile time, and what it fits:
 * each `@ts-expect-error` is a mistake that must not compile. Checked by
 * `tsc --noEmit`, never run.
 */

import {
	createMemoryStores,
	janus,
	type SocialProvider,
	scryptHasher,
} from '@softistx/janus';
import { z } from 'zod';
import {
	clavixProvider,
	github,
	google,
	microsoft,
	oauth2Provider,
	oidcProvider,
	oidcStepUp,
} from '../../src/index';

const credentials = {
	clientId: 'id',
	clientSecret: 'secret',
	redirectUri: 'https://app.example.test/callback',
};

// Every provider this package builds is a SocialProvider.
const providers: Record<string, SocialProvider> = {
	google: google({ ...credentials, hostedDomain: 'example.test' }),
	oidcStepUp: oidcStepUp({
		...credentials,
		issuer: 'https://idp.example.test',
		acrValues: ['urn:mfa'],
		maxAge: 300,
	}),
	github: github(credentials),
	microsoft: microsoft({ ...credentials, tenant: 'organizations' }),
	oidc: oidcProvider({ ...credentials, issuer: 'https://idp.example.test' }),
	custom: oauth2Provider({
		...credentials,
		authorizationEndpoint: 'https://idp.example.test/authorize',
		tokenEndpoint: 'https://idp.example.test/token',
		scopes: ['profile'],
		identity: async (accessToken, fetch) => {
			const answer = await fetch('https://idp.example.test/me', {
				headers: { authorization: `Bearer ${accessToken}` },
			});
			const me = (await answer.json()) as { id: string };
			return { accountId: me.id, email: null, emailVerified: false };
		},
	}),
};

// They go under a user type's `social.providers`.
janus({
	user: z.object({ email: z.email() }),
	store: createMemoryStores(),
	hasher: scryptHasher(),
	social: { providers },
});

// The global fetch fits the `fetch` option, and so does a plain function.
google({ ...credentials, fetch });
github({ ...credentials, fetch: async () => new Response('{}') });

// @ts-expect-error — the secret is required
google({ clientId: 'id', redirectUri: credentials.redirectUri });

// google and github take the secret's file instead of its value.
google({
	clientId: 'id',
	clientSecretFile: '/run/secrets/google',
	redirectUri: credentials.redirectUri,
});
github({
	clientId: 'id',
	clientSecretFile: '/run/secrets/github',
	redirectUri: credentials.redirectUri,
});

// @ts-expect-error — google takes the secret's value or its file, never both
google({ ...credentials, clientSecretFile: '/run/secrets/google' });

// @ts-expect-error — github takes the secret's value or its file, never both
github({ ...credentials, clientSecretFile: '/run/secrets/github' });

// @ts-expect-error — the redirect URI is required
github({ clientId: 'id', clientSecret: 'secret' });

// @ts-expect-error — oidcProvider needs the issuer
oidcProvider(credentials);

// @ts-expect-error — oidcStepUp needs the tenant's issuer
oidcStepUp(credentials);

// @ts-expect-error — acrValues is the step-up presets' alone
google({ ...credentials, acrValues: ['urn:mfa'] });

// @ts-expect-error — oauth2Provider needs identity
oauth2Provider({
	...credentials,
	authorizationEndpoint: 'https://idp.example.test/authorize',
	tokenEndpoint: 'https://idp.example.test/token',
	scopes: ['profile'],
});

// @ts-expect-error — hostedDomain is Google's alone
github({ ...credentials, hostedDomain: 'example.test' });

// @ts-expect-error — tenant is Microsoft's alone
google({ ...credentials, tenant: 'common' });

// @ts-expect-error — insecure requests are not an option anywhere
google({ ...credentials, allowInsecureRequests: true as const });

oauth2Provider({
	...credentials,
	authorizationEndpoint: 'https://idp.example.test/authorize',
	tokenEndpoint: 'https://idp.example.test/token',
	scopes: [],
	// @ts-expect-error — the identity must say whether the e-mail is verified
	identity: async () => ({ accountId: 'x', email: null }),
});

// Pushed authorization requests and DPoP: OpenID Connect providers only.
const idp = 'https://idp.example.test';

// @ts-expect-error — pushedAuthorization is 'auto' or 'always'
oidcProvider({ ...credentials, issuer: idp, pushedAuthorization: 'sometimes' });

// @ts-expect-error — dpop is true or an algorithm, never false
oidcProvider({ ...credentials, issuer: idp, dpop: false });

// @ts-expect-error — dpop signs with ES256 or EdDSA
oidcProvider({ ...credentials, issuer: idp, dpop: { algorithm: 'RS256' } });

// @ts-expect-error — google takes no dpop option
google({ ...credentials, dpop: true });

// @ts-expect-error — google takes no pushedAuthorization option
google({ ...credentials, pushedAuthorization: 'always' });

// @ts-expect-error — microsoft takes no dpop option
microsoft({ ...credentials, dpop: true });

// @ts-expect-error — microsoft takes no pushedAuthorization option
microsoft({ ...credentials, pushedAuthorization: 'always' });

// @ts-expect-error — github takes no dpop option
github({ ...credentials, dpop: true });

// @ts-expect-error — github takes no pushedAuthorization option
github({ ...credentials, pushedAuthorization: 'always' });

oauth2Provider({
	...credentials,
	authorizationEndpoint: `${idp}/authorize`,
	tokenEndpoint: `${idp}/token`,
	scopes: [],
	identity: async () => ({ accountId: 'x', email: null, emailVerified: false }),
	// @ts-expect-error — oauth2Provider takes no dpop option
	dpop: true,
});

oauth2Provider({
	...credentials,
	authorizationEndpoint: `${idp}/authorize`,
	tokenEndpoint: `${idp}/token`,
	scopes: [],
	identity: async () => ({ accountId: 'x', email: null, emailVerified: false }),
	// @ts-expect-error — oauth2Provider takes no pushedAuthorization option
	pushedAuthorization: 'always',
});

const clavix = {
	issuer: idp,
	clientId: 'id',
	clientSecretFile: '/run/secrets/clavix',
	redirectUri: 'https://app.example.test/callback',
};

clavixProvider({
	issuer: idp,
	clientId: 'id',
	// @ts-expect-error — clavixProvider reads its secret from a file: no clientSecret value
	clientSecret: 'secret',
	clientSecretFile: '/run/secrets/clavix',
	redirectUri: clavix.redirectUri,
});

// @ts-expect-error — clavixProvider needs the path of its secret file
clavixProvider({
	issuer: idp,
	clientId: 'id',
	redirectUri: clavix.redirectUri,
});

// @ts-expect-error — clavixProvider needs a redirectUri
clavixProvider({
	issuer: idp,
	clientId: 'id',
	clientSecretFile: clavix.clientSecretFile,
});

// @ts-expect-error — trustProviderMfa is a boolean
clavixProvider({ ...clavix, trustProviderMfa: 'yes' });

// @ts-expect-error — mfaMaxAge is a number of seconds
clavixProvider({ ...clavix, mfaMaxAge: '600' });

// @ts-expect-error — clavixProvider takes no dpop option: it is always on
clavixProvider({ ...clavix, dpop: true });

// @ts-expect-error — clavixProvider takes no pushedAuthorization option: it is always on
clavixProvider({ ...clavix, pushedAuthorization: 'always' });

// These keep compiling.
const secured: SocialProvider[] = [
	oidcProvider({ ...credentials, issuer: idp, dpop: true }),
	oidcProvider({ ...credentials, issuer: idp, dpop: { algorithm: 'EdDSA' } }),
	oidcStepUp({ ...credentials, issuer: idp, pushedAuthorization: 'always' }),
	clavixProvider({ ...clavix, trustProviderMfa: true }),
];
void secured;
