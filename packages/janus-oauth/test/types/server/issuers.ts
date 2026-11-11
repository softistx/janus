/**
 * What `createOAuthIssuers` and the function form of `oauthResolvers` refuse.
 * Each `@ts-expect-error` is a mistake that must not compile. Checked by
 * `bun check`, never run.
 */

import { oauthResolvers } from '../../../src/graphql/index';
import { createOAuthIssuers } from '../../../src/index';
import { auth, issuer, oauth, resources, store } from '../setup';

interface Tenant {
	readonly issuer: string;
	readonly version: string;
	readonly host: string;
}

declare function byHost(request: Request): Tenant | null;

// What must keep compiling: a sync or async resolve and build, the cache, the endpoints.
const issuers = createOAuthIssuers<Tenant>({
	resolve: byHost,
	build: async (tenant) => ({
		auth,
		store,
		issuer: tenant.issuer,
		resources,
	}),
	endpoints: (tenant) => ({ consentUrl: `https://${tenant.host}/consent` }),
	cache: { max: 10, idle: '30m' },
});
const answer: Promise<Response> = issuers.handle(new Request(issuer));
void answer;
oauthResolvers({ oauth: () => oauth });
oauthResolvers({ oauth: async () => oauth });

// A resolved issuer has an issuer and a version.
createOAuthIssuers({
	// @ts-expect-error resolve must answer { issuer, version } or null
	resolve: () => ({ issuer }),
	build: () => ({ auth, store, issuer, resources }),
});

// build answers server options, not a server.
createOAuthIssuers<Tenant>({
	resolve: byHost,
	// @ts-expect-error build answers the options of createOAuthServer
	build: () => oauth,
});

// The cache's idle time is a duration with its unit.
createOAuthIssuers<Tenant>({
	resolve: byHost,
	build: () => ({ auth, store, issuer, resources }),
	// @ts-expect-error idle is a duration with its unit, not '1 hour'
	cache: { idle: '1 hour' },
});

// Evicting takes the issuer identifier.
// @ts-expect-error evict takes an issuer string
issuers.evict(1);

// Without endpoints there is no handle.
const bare = createOAuthIssuers<Tenant>({
	resolve: byHost,
	build: () => ({ auth, store, issuer, resources }),
});
// @ts-expect-error handle exists only when endpoints is given
bare.handle(new Request(issuer));
