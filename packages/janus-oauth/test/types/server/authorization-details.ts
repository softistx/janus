/**
 * What the authorization details (RFC 9396) refuse. Each `@ts-expect-error` is a mistake that must not compile. Checked by
 * `bun check`, never run.
 */

import { z } from 'zod';
import {
	type AccessTokenClaimsContext,
	type AuthorizationView,
	type BearerCaller,
	createOAuthServer,
	type OAuthAuthorizationDetail,
	type OAuthAuthorizationDetailType,
	type OAuthErrorCode,
	type OAuthIntrospection,
	type OAuthPrincipal,
	type OAuthResource,
	type OAuthTokenResponse,
	type OAuthTokenResponseContext,
} from '../../../src/index';
import { auth, issuer, store } from '../setup';

const schema = z.object({ type: z.literal('payment'), amount: z.number() });

// What compiles: a resource that declares a type, with or without scopes; details with their own fields.
const declaring: OAuthResource = {
	scopes: [],
	authorizationDetails: { payment: { schema } },
};
createOAuthServer({
	auth,
	store,
	issuer,
	resources: { 'https://api.example.test/pay': declaring },
});
const detail: OAuthAuthorizationDetail = {
	type: 'payment',
	locations: ['https://api.example.test/pay'],
	amount: 12.5,
	creditor: { name: 'Ada', accounts: ['a', 'b'] },
};
void detail;
const entry: OAuthAuthorizationDetailType = { schema };
void entry;
const code: OAuthErrorCode = 'invalid_authorization_details';
void code;

// A detail has a type.
// @ts-expect-error a detail needs a type
const noType: OAuthAuthorizationDetail = { amount: 1 };
void noType;

// The type is a string.
// @ts-expect-error type is not a number
const numericType: OAuthAuthorizationDetail = { type: 7 };
void numericType;

// `locations` is a list of strings.
// @ts-expect-error locations is not one string
const oneLocation: OAuthAuthorizationDetail = { type: 'a', locations: 'x' };
void oneLocation;

// A detail holds JSON, not functions or dates.
// @ts-expect-error a function is not JSON
const fnField: OAuthAuthorizationDetail = { type: 'a', check: () => true };
void fnField;
// @ts-expect-error a Date is not JSON
const dateField: OAuthAuthorizationDetail = { type: 'a', at: new Date() };
void dateField;

// A declared type needs its schema.
// @ts-expect-error an entry without a schema
const noSchema: OAuthAuthorizationDetailType = {};
void noSchema;

// The declaration is an object of entries, not a list of names.
const names: OAuthResource = {
	scopes: ['read'],
	// @ts-expect-error authorizationDetails is not a list of type names
	authorizationDetails: ['payment'],
};
void names;

// The error code is RFC 9396's, spelled in full.
// @ts-expect-error 'invalid_authorization_detail' is not an OAuthErrorCode
const misspelled: OAuthErrorCode = 'invalid_authorization_detail';
void misspelled;

// `scopes` is still required: a resource that declares no scopes says so with [].
// @ts-expect-error scopes is required
const noScopes: OAuthResource = {
	authorizationDetails: { payment: { schema } },
};
void noScopes;

// What `approve` takes: details to allow, as details.
const server = createOAuthServer({
	auth,
	store,
	issuer,
	resources: { 'https://api.example.test/pay': declaring },
});
void server.approve({ id: 'u' }, 'r', { authorizationDetails: [detail] });
// @ts-expect-error authorizationDetails is a list of details, not the wire text
void server.approve({ id: 'u' }, 'r', { authorizationDetails: '[]' });
void server.approve({ id: 'u' }, 'r', {
	// @ts-expect-error each allowed detail needs a type
	authorizationDetails: [{ amount: 1 }],
});

// The consent view always carries the details, so a screen cannot forget them.
declare const view: AuthorizationView;
const shown: readonly OAuthAuthorizationDetail[] = view.authorizationDetails;
void shown;
// @ts-expect-error a hand-built AuthorizationView needs authorizationDetails
const handBuilt: AuthorizationView = {
	requestId: 'r',
	client: { id: 'c', name: 'C' },
	resource: 'https://api.example.test/pay',
	scopes: [],
	redirectUri: 'https://client.example.test/callback',
	expiresAt: new Date(),
};
void handBuilt;
// @ts-expect-error the view's details are read-only: the consent screen cannot edit what it shows
view.authorizationDetails.push(detail);

// What the token holds: the principal, the caller and the hook contexts always carry the details, so an API cannot forget them.
declare const principal: OAuthPrincipal;
const held: readonly OAuthAuthorizationDetail[] =
	principal.authorizationDetails;
void held;
// @ts-expect-error a hand-built OAuthPrincipal needs authorizationDetails
const handPrincipal: OAuthPrincipal = {
	userId: 'u',
	clientId: 'c',
	clientName: null,
	grantId: 'g',
	scopes: [],
	bound: null,
	jkt: null,
};
void handPrincipal;
// @ts-expect-error the principal's details are read-only: an API cannot edit what the token holds
principal.authorizationDetails.push(detail);

declare const caller: BearerCaller;
// @ts-expect-error a hand-built BearerCaller needs authorizationDetails
const handCaller: BearerCaller = {
	kind: 'oauth',
	id: 'g',
	name: 'C',
	userId: 'u',
	scopes: [],
	bound: null,
};
void handCaller;
void caller.authorizationDetails;

// The claims hook sees a copy it cannot grow, and the token response hook the same.
declare const claimsContext: AccessTokenClaimsContext;
// @ts-expect-error the claims hook's details are read-only
claimsContext.authorizationDetails.push(detail);
declare const responseContext: OAuthTokenResponseContext;
// @ts-expect-error the tokenResponse hook's details are read-only
responseContext.authorizationDetails.push(detail);

// The answers: the token response and the introspection carry the details as a list of details, only when the token is active.
const answer: OAuthTokenResponse = {
	access_token: 'a',
	token_type: 'Bearer',
	expires_in: 1,
	scope: '',
	authorization_details: [detail],
};
void answer;
const wrongAnswer: OAuthTokenResponse = {
	access_token: 'a',
	token_type: 'Bearer',
	expires_in: 1,
	scope: '',
	// @ts-expect-error the token response's authorization_details is a list of details, not the wire text
	authorization_details: '[]',
};
void wrongAnswer;
declare const introspected: OAuthIntrospection;
// @ts-expect-error an inactive introspection answer carries no authorization_details
void introspected.authorization_details;
if (introspected.active) void introspected.authorization_details;
