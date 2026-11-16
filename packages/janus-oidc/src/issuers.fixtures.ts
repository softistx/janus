import {
	createOAuthIssuers,
	type OAuthServerOptions,
} from '@softistx/janus-oauth';
import {
	rawOptions,
	resource,
	serverOptions,
	type Tenant,
	tenant,
} from '../test/flow';
import { createOidcProvider } from './create';

export const hosts = { a: 'a.example.test', b: 'b.example.test' } as const;
export const issuerOf = (name: keyof typeof hosts) => `https://${hosts[name]}`;
export const at = (
	name: keyof typeof hosts,
	path: string,
	init?: RequestInit,
) =>
	new Request(`${issuerOf(name)}${path}`, {
		...init,
		headers: { host: hosts[name], ...init?.headers },
	});

export async function wire() {
	const oidc = createOidcProvider(
		rawOptions({ claims: ({ id }) => ({ email: `${id}@example.test` }) }),
	);
	const tenants = { a: await tenant(), b: await tenant('EdDSA') } as Record<
		keyof typeof hosts,
		Tenant
	>;
	const issuers = createOAuthIssuers<{
		issuer: string;
		version: string;
		name: keyof typeof hosts;
	}>({
		resolve: (request) => {
			const host = request.headers.get('host');
			const name = host === hosts.a ? 'a' : host === hosts.b ? 'b' : null;
			return name === null
				? null
				: { issuer: issuerOf(name), version: '1', name };
		},
		build: ({ name }): OAuthServerOptions =>
			serverOptions(tenants[name], oidc, { issuer: issuerOf(name) }),
		endpoints: { consentUrl: '/consent' },
	});
	return {
		oidc,
		tenants,
		issuers,
		handlers: oidc.issuers(issuers, { resource }),
	};
}
