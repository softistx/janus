/**
 * What bound grants and `bearerCaller` refuse. Each `@ts-expect-error` is a mistake that must not compile. Checked by
 * `bun check`, never run.
 */

import { oauthResolvers } from '../../../src/graphql/index';
import {
	type BearerCaller,
	bearerCaller,
	type OAuthBound,
	type OAuthPrincipal,
	protectedResource,
	type ServiceKeyCaller,
} from '../../../src/index';
import { auth, authWithService, issuer, oauth } from '../setup';

declare const user: { readonly id: string };
declare const requestId: string;
declare const principal: OAuthPrincipal;
declare const request: Request;

const workspace: OAuthBound = { type: 'workspace', id: 'w1' };

// A grant bound to one object: the object as a type and an id.
void oauth.approve(user, requestId, { scopes: ['read'], bound: workspace });
void oauth.grants.list(user, { bound: workspace });
void oauth.grants.listBound(workspace, { limit: 10 });
void oauth.grants.revokeAllBound(user, workspace);

// @ts-expect-error a bound is { type, id }, not the id alone
void oauth.approve(user, requestId, { bound: 'w1' });

// @ts-expect-error a bound names its type as well as its id
void oauth.approve(user, requestId, { bound: { id: 'w1' } });

// @ts-expect-error a bound's fields are read-only
workspace.id = 'w2';

// A principal's bound is null when the grant names none: check before reading it.
if (principal.bound) void principal.bound.id;
// @ts-expect-error principal.bound may be null
void principal.bound.id;

// bearerCaller over janus()'s result: a caller, or the Response to answer.
const resource = protectedResource({
	resource: 'https://api.example.test/mcp',
	issuer,
	scopes: ['read'],
});
const callerOf = bearerCaller({ accounts: auth, oauth, resource });
void (async () => {
	const caller = await callerOf(request);
	if (caller instanceof Response) return caller;
	const known: BearerCaller = caller;
	return known.userId;
})();
void (async () => {
	const caller = await callerOf(request);
	// @ts-expect-error the result may be a refusal Response: narrow it first
	const known: BearerCaller = caller;
	return known;
})();

// Service keys: the instance with `apiKeys.service` answers a caller or a service key's.
const serviceCallerOf = bearerCaller({
	accounts: authWithService,
	oauth,
	resource,
	serviceKeys: true,
});
void (async () => {
	const caller = await serviceCallerOf(request);
	if (caller instanceof Response) return caller;
	const service: ServiceKeyCaller | BearerCaller = caller;
	return service;
})();

void (async () => {
	const caller = await serviceCallerOf(request);
	if (caller instanceof Response) return caller;
	// @ts-expect-error with serviceKeys the caller may be a ServiceKeyCaller: narrow on `kind`
	const user: BearerCaller = caller;
	return user;
})();

bearerCaller({
	accounts: authWithService,
	oauth,
	resource,
	// @ts-expect-error serviceKeys is `true` or absent, never `false`
	serviceKeys: false,
});

// @ts-expect-error bearerCaller needs the resource it guards
bearerCaller({ accounts: auth, oauth });

// The GraphQL binding check: a predicate of the viewer, the object and the context.
oauthResolvers({
	oauth,
	freshWithin: '5m',
	bound: { allowed: (_viewer, bound) => bound.type === 'workspace' },
});
oauthResolvers({
	oauth,
	freshWithin: '5m',
	// @ts-expect-error allowed is a function, not a flag
	bound: { allowed: true },
});
oauthResolvers({
	oauth,
	freshWithin: '5m',
	// @ts-expect-error required alone does not say who may bind to what
	bound: { required: true },
});
