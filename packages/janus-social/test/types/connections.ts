/**
 * What the OIDC connection record and its source refuse at compile time:
 * each `@ts-expect-error` is a mistake that must not compile. Checked by
 * `tsc --noEmit`, never run.
 */

import {
	type ConnectionSource,
	createMemoryConnections,
	type OidcConnection,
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
