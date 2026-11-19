/**
 * What the OIDC connection record and its source refuse at compile time:
 * each `@ts-expect-error` is a mistake that must not compile. Checked by
 * `tsc --noEmit`, never run.
 */

import type { SocialProvider } from '@softistx/janus';
import {
	type ConnectionSource,
	createMemoryConnections,
	type OidcConnection,
	oidcConnections,
} from '../../src/index';

const client = { id: 'client', secret: 'secret' };

// The record that must keep compiling.
export const record: OidcConnection = {
	id: 'acme',
	issuer: 'https://idp.acme.test',
	client: { ...client, idTokenSignedResponseAlg: 'ES256' },
	domains: ['acme.test'],
	emailTrust: 'domain',
	revision: 1,
};

// @ts-expect-error — the issuer is required
export const noIssuer: OidcConnection = {
	id: 'a',
	client,
	domains: [],
	revision: 1,
};

export const noneAlg: OidcConnection = {
	...record,
	// @ts-expect-error — an unsigned ID token cannot be written
	client: { ...client, idTokenSignedResponseAlg: 'none' },
};

export const hmacAlg: OidcConnection = {
	...record,
	// @ts-expect-error — a shared-secret algorithm cannot be written
	client: { ...client, idTokenSignedResponseAlg: 'HS256' },
};

// @ts-expect-error — an unknown e-mail trust
export const trust: OidcConnection = { ...record, emailTrust: 'always' };

// The source answers null for an absence.
export const source: ConnectionSource = createMemoryConnections([record]);

export const undefinedAnswer: ConnectionSource = {
	// @ts-expect-error — an absence is null, never undefined
	findConnection: async () => undefined,
	findConnectionByDomain: async () => null,
};

const wiring = { source, redirectUri: 'https://app.example.test/callback' };
export const facade = oidcConnections(wiring);
// The facade's resolve fits the core's `social.resolveProvider`.
export const resolver: (name: string) => Promise<SocialProvider | null> =
	facade.resolve;

// A redirect URI per connection, and the callback bound to the one its URL names.
export const perConnection = oidcConnections({
	source,
	redirectUri: (connection) =>
		`https://app.example.test/sso/${connection.id}/callback`,
});
export const boundCallback: URLSearchParams = perConnection.callback(
	'acme',
	new URLSearchParams(),
);
export const advertised: Promise<boolean> = facade.advertisesIssParameter({
	issuer: record.issuer,
});
export const strict: OidcConnection = { ...record, requireIssParameter: true };

// @ts-expect-error — a callback is bound from URLSearchParams, not a string
export const stringCallback = facade.callback('acme', 'code=1');

export const textFlag: OidcConnection = {
	...record,
	// @ts-expect-error — the flag is a boolean
	requireIssParameter: 'true',
};

export const numberRedirect = oidcConnections({
	source,
	// @ts-expect-error — the function answers the URL, a string
	redirectUri: () => 42,
});

// @ts-expect-error — the source is required
export const noSource = oidcConnections({ redirectUri: wiring.redirectUri });

// @ts-expect-error — the redirect URI is required
export const noRedirect = oidcConnections({ source });

// @ts-expect-error — home-realm discovery takes an e-mail address, not an object
export const wrongEmail = facade.forEmail({ email: 'ada@acme.test' });

export const stringDomains: OidcConnection = {
	...record,
	// @ts-expect-error — domains is a list, not a string
	domains: 'acme.test',
};

export const flagRevision: OidcConnection = {
	...record,
	// @ts-expect-error — a revision is a string or a number
	revision: true,
};

// A record without a revision still compiles: it is optional bookkeeping.
const { revision: _bookkeeping, ...withoutRevision } = record;
export const noRevision: OidcConnection = withoutRevision;

// @ts-expect-error — the facade has no `forget`: it caches nothing per record
export const forgotten = facade.forget('acme');
