/**
 * What post-logout redirect URIs (RP-Initiated Logout 1.0) refuse. Each `@ts-expect-error` is a mistake that must not compile. Checked by
 * `bun check`, never run.
 */

import type { OAuthClientInfo } from '../../../src/index';
import { oauth } from '../setup';

// What compiles: a list on createClient, none at all, and the lookup that reads it back.
void oauth.createClient({
	name: 'App',
	redirectUris: ['https://app.example.test/cb'],
	postLogoutRedirectUris: ['https://app.example.test/bye'],
});
void oauth.createClient({
	name: 'App',
	redirectUris: ['https://app.example.test/cb'],
});
const lookup: Promise<OAuthClientInfo | null> = oauth.client('app');

void oauth.createClient({
	name: 'App',
	redirectUris: ['https://app.example.test/cb'],
	// @ts-expect-error postLogoutRedirectUris is a list, not one URI
	postLogoutRedirectUris: 'https://app.example.test/bye',
});

void oauth.createClient({
	name: 'App',
	redirectUris: ['https://app.example.test/cb'],
	// @ts-expect-error every entry is a URI string
	postLogoutRedirectUris: [42],
});

export { lookup };
