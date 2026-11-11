/**
 * The issuers specs' setup: two tenants by host, each with its own memory
 * store, one shared `janus()` instance and a clock the spec drives. Specs only.
 */

import { clientId, redirectUri, resource, setup } from '../../test/flow';
import type { OAuthServerOptions } from '../server/options';
import { createMemoryOAuthStore } from '../store/memory';
import { createOAuthIssuers } from './create';
import type { OAuthIssuerKey, OAuthIssuersOptions } from './types';

export interface Tenant extends OAuthIssuerKey {
	readonly host: string;
}

export const hosts = { a: 'a.example.test', b: 'b.example.test' } as const;

export function tenantOf(name: keyof typeof hosts, version = '1'): Tenant {
	return { host: hosts[name], issuer: `https://${hosts[name]}`, version };
}

export const at = (host: string, path = '/') =>
	new Request(`https://${host}${path}`, { headers: { host } });

export function wire(overrides: Partial<OAuthIssuersOptions<Tenant>> = {}) {
	const env = setup();
	const tenants = new Map<string, Tenant>([
		[hosts.a, tenantOf('a')],
		[hosts.b, tenantOf('b')],
	]);
	const stores = new Map<string, ReturnType<typeof createMemoryOAuthStore>>();
	const built: string[] = [];
	const resolved: string[] = [];
	const build = async (tenant: Tenant): Promise<OAuthServerOptions> => {
		built.push(`${tenant.issuer}@${tenant.version}`);
		await Promise.resolve();
		let store = stores.get(tenant.issuer);
		if (store === undefined) {
			store = createMemoryOAuthStore();
			stores.set(tenant.issuer, store);
			await store.upsertClient({
				id: clientId,
				name: 'Example client',
				redirectUris: [redirectUri],
				source: 'registered',
				createdAt: env.clock.now(),
				expiresAt: null,
			});
		}
		return {
			auth: env.auth,
			store,
			issuer: tenant.issuer,
			resources: { [resource]: { scopes: ['read', 'write'] } },
			clock: env.clock,
		};
	};
	const issuers = createOAuthIssuers<Tenant>({
		resolve: (request) => {
			const host = request.headers.get('host') ?? '';
			resolved.push(host);
			return tenants.get(host) ?? null;
		},
		build,
		endpoints: { consentUrl: '/consent' },
		clock: env.clock,
		...overrides,
	});
	return { ...env, issuers, tenants, stores, built, resolved, build };
}
