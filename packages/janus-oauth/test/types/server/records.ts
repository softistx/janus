/**
 * What the records, the error class and the selector refuse. Each `@ts-expect-error` is a mistake that must not compile. Checked by
 * `bun check`, never run.
 */

import {
	type OAuthAuthorizationRequestRecord,
	type OAuthClientCountOptions,
	type OAuthClientRecord,
	OAuthError,
	type OAuthResourceSelector,
} from '../../../src/index';

// PKCE is S256 only: a record cannot say 'plain'.
const plain: OAuthAuthorizationRequestRecord = {
	id: 'r',
	clientId: 'c',
	redirectUri: 'https://client.example.test/callback',
	resource: 'https://api.example.test/mcp',
	scopes: ['read'],
	state: null,
	codeChallenge: 'x',
	// @ts-expect-error codeChallengeMethod is 'S256'
	codeChallengeMethod: 'plain',
	createdAt: new Date(),
	expiresAt: new Date(),
};
void plain;

// A client that came by neither path.
const imported: OAuthClientRecord = {
	id: 'c',
	name: 'n',
	redirectUris: [],
	// @ts-expect-error source is 'registered' | 'metadata'
	source: 'imported',
	createdAt: new Date(),
	expiresAt: null,
};
void imported;

// A count of the clients of a source that is neither of the two.
const counted: OAuthClientCountOptions = {
	// @ts-expect-error source is 'registered' | 'metadata'
	source: 'dynamic',
};
void counted;
// One source, or none for every client, must keep compiling.
const registeredOnly: OAuthClientCountOptions = { source: 'registered' };
const everyClient: OAuthClientCountOptions = {};
void registeredOnly;
void everyClient;

// An error code RFC 6749 does not define.
// @ts-expect-error 'server_error' is not an OAuthErrorCode this package throws
new OAuthError('server_error', 'nope');

// A record is read-only once handed over.
const record: OAuthClientRecord = {
	id: 'c',
	name: 'n',
	redirectUris: ['https://client.example.test/callback'],
	source: 'registered',
	createdAt: new Date(),
	expiresAt: null,
};
// @ts-expect-error redirectUris is readonly
record.redirectUris.push('https://evil.example');

// A selector names exactly one of `equals` and `differs`.
// @ts-expect-error equals and differs together are refused
const both: OAuthResourceSelector = { equals: 'a', differs: 'b' };
// @ts-expect-error a selector with neither key is refused
const neither: OAuthResourceSelector = {};
void both;
void neither;

// Each of the two shapes alone must keep compiling.
const equalsOnly: OAuthResourceSelector = { equals: 'https://a.example.test' };
const differsOnly: OAuthResourceSelector = {
	differs: 'https://a.example.test',
};
void equalsOnly;
void differsOnly;

// A client authenticates by `none` or `client_secret_basic` only: not in the body, not with a key.
const post: OAuthClientRecord = {
	id: 'c',
	name: 'App',
	redirectUris: ['https://client.example.test/callback'],
	source: 'registered',
	createdAt: new Date(),
	expiresAt: null,
	// @ts-expect-error client_secret_post is not offered
	tokenEndpointAuthMethod: 'client_secret_post',
};
void post;
