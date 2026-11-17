/**
 * What the token exchange options (RFC 8693) refuse. Each `@ts-expect-error` is a mistake that must not compile. Checked by
 * `bun check`, never run.
 */

import {
	createOAuthServer,
	type OAuthClientGrantType,
	type OAuthTokenExchangeContext,
	type OAuthTokenExchangeOptions,
	type OAuthTokenExchangePolicy,
	TOKEN_EXCHANGE_GRANT,
} from '../../../src/index';
import { auth, issuer, resources, store } from '../setup';

// What compiles: a policy, sync or async, the URN as a client's grant type, a policy that narrows.
const options: OAuthTokenExchangeOptions = {
	policy: (context) =>
		context.actor === null
			? { mode: 'impersonation' }
			: { mode: 'delegation', scopes: ['read'] },
};
createOAuthServer({ auth, store, issuer, resources, tokenExchange: options });
createOAuthServer({
	auth,
	store,
	issuer,
	resources,
	tokenExchange: { policy: async () => null },
});
const grant: OAuthClientGrantType = TOKEN_EXCHANGE_GRANT;
void grant;
const allowed: OAuthTokenExchangePolicy = { mode: 'delegation' };
void allowed;

// The grant is switched on by a policy, not by a flag.
createOAuthServer({
	auth,
	store,
	issuer,
	resources,
	// @ts-expect-error tokenExchange is not a boolean
	tokenExchange: true,
});

// A policy is required.
// @ts-expect-error tokenExchange needs a policy
const noPolicy: OAuthTokenExchangeOptions = {};
void noPolicy;

// The grant type is the URN, not the short name.
// @ts-expect-error 'token-exchange' is not an OAuthClientGrantType
const shortName: OAuthClientGrantType = 'token-exchange';
void shortName;

// A policy's mode is delegation or impersonation.
// @ts-expect-error 'forward' is not a mode
const badMode: OAuthTokenExchangePolicy = { mode: 'forward' };
void badMode;

// A policy that answers no mode refuses nothing and allows nothing.
// @ts-expect-error a policy needs a mode
const noMode: OAuthTokenExchangePolicy = { scopes: ['read'] };
void noMode;

// The scopes are a list.
const stringScopes: OAuthTokenExchangePolicy = {
	mode: 'delegation',
	// @ts-expect-error scopes is a list, not a string
	scopes: 'read',
};
void stringScopes;

// A hook answers a policy or null, not a bare mode.
createOAuthServer({
	auth,
	store,
	issuer,
	resources,
	tokenExchange: {
		// @ts-expect-error a policy hook answers a policy or null, not a string
		policy: () => 'delegation',
	},
});

// The context is data: the hook cannot rewrite what it was given.
declare const context: OAuthTokenExchangeContext;
// @ts-expect-error subject.userId is read-only
context.subject.userId = 'someone-else';
// @ts-expect-error scopes is a read-only list
context.scopes.push('admin');

// The policy may narrow the authorization details (RFC 9396), as a list of them.
const narrowed: OAuthTokenExchangePolicy = {
	mode: 'delegation',
	authorizationDetails: context.authorizationDetails.filter(
		(d) => d.type === 'payment',
	),
};
void narrowed;
const stringDetails: OAuthTokenExchangePolicy = {
	mode: 'delegation',
	// @ts-expect-error authorizationDetails is a list of details, not wire text
	authorizationDetails: '[{"type":"payment"}]',
};
void stringDetails;
// @ts-expect-error authorizationDetails is a read-only list
context.authorizationDetails.push({ type: 'payment' });
// @ts-expect-error a hand-built subject must carry its authorizationDetails
const subject: OAuthTokenExchangeContext['subject'] = {
	userId: 'user-1',
	clientId: 'client-1',
	scopes: ['read'],
	resource: 'https://api.example.test',
};
void subject;
