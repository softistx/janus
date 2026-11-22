/** Two tenants on the fake: their records, a mutable source and the core wired through `resolveProvider`. */

import { spyOn } from 'bun:test';
import { createMemoryStores, janus, scryptHasher } from '@softistx/janus';
import { z } from 'zod';
import { type Fake, json, startFake } from '../../test/fake-provider';
import { type OidcServer, serveOidc } from '../../test/oidc-server';
import { normalizeDomain } from './domain';
import {
	createConnections,
	type OidcConnections,
	type OidcConnectionsOptions,
} from './oidc-connections';
import type { ConnectionSource } from './types';

export const REDIRECT = 'https://app.example.test/callback';
export const SECRET = 'SECRET-client-secret';
const person = z.strictObject({ email: z.email(), name: z.string() });

/** A record for tenant `id`, served at `https://idp-<id>.test`; `over` is merged on top. */
export function record(id: string, over: Record<string, unknown> = {}) {
	return {
		id,
		issuer: `https://idp-${id}.test`,
		client: { id: `client-${id}`, secret: SECRET },
		domains: [`${id}.test`],
		revision: 1,
		...over,
	};
}

/** A source over a mutable table of raw records, as an application's table would be. */
export function tableSource(table: Map<string, unknown>) {
	const source = {
		findConnection: async (id: string) => table.get(id) ?? null,
		findConnectionByDomain: async (domain: string) =>
			[...table.values()].find((row) =>
				(row as { domains: string[] }).domains.some(
					(owned) => normalizeDomain(owned) === domain,
				),
			) ?? null,
	};
	return source as unknown as ConnectionSource;
}

export interface Rig {
	readonly fake: Fake;
	readonly table: Map<string, unknown>;
	readonly connections: OidcConnections;
	readonly servers: Record<string, OidcServer>;
	/** The tuning handle of tenant `id`'s server. */
	server(id: string): OidcServer;
	readonly calls: (host: string, path: string) => number;
	close(): void;
}

/** Starts the fake with a server per tenant in `ids` and a facade over `table`. */
export function rig(
	ids: readonly string[],
	over: Partial<OidcConnectionsOptions> = {},
	records: Record<string, Record<string, unknown>> = {},
	/** The tenants whose server advertises the RFC 9207 `iss` response parameter. */
	advertising: readonly string[] = [],
	/** The tenants whose server serves a userinfo endpoint. */
	withUserinfo: readonly string[] = [],
): Rig {
	const fake = startFake();
	const table = new Map<string, unknown>();
	const servers: Record<string, OidcServer> = {};
	for (const [index, id] of ids.entries()) {
		const row = record(id, records[id]);
		table.set(id, row);
		servers[id] = serveOidc(fake, {
			host: `idp-${id}.test`,
			issuer: row.issuer,
			clientId: row.client.id,
			keyIndex: index,
			issParameter: advertising.includes(id),
			userinfo: withUserinfo.includes(id),
			metadata: { pushed_authorization_request_endpoint: `${row.issuer}/par` },
		});
		// A verified address of the tenant's own domain: the default policy trusts it.
		servers[id].claims = { email: `ada@${id}.test` };
		fake.on(`idp-${id}.test`, '/par', () =>
			json({ request_uri: 'urn:par:abc', expires_in: 60 }, 201),
		);
	}
	const connections = createConnections(
		{
			source: tableSource(table),
			redirectUri: REDIRECT,
			fetch: fake.fetch,
			...over,
		},
		async () => ['8.8.8.8'],
	);
	return {
		fake,
		table,
		connections,
		servers,
		server: (id) => {
			const found = servers[id];
			if (found === undefined) throw new Error(`no server for ${id}`);
			return found;
		},
		calls: (host, path) =>
			fake.calls.filter((call) => call.host === host && call.path === path)
				.length,
		close: () => fake.close(),
	};
}

/** The core, resolving its providers through the facade. */
export function core(connections: OidcConnections) {
	return janus({
		user: person,
		password: { login: 'email' },
		store: createMemoryStores(),
		hasher: scryptHasher({ cost: 10 }),
		social: {
			resolveProvider: connections.resolve,
			signUp: (profile) => ({
				email: profile.email ?? '',
				name: profile.name ?? 'Unnamed',
			}),
		},
	});
}

/** Starts a sign-in with `provider`; the callback the visitor comes back with. */
export async function begin(
	where: Rig,
	auth: ReturnType<typeof core>,
	provider: string,
	code = 'good-code',
) {
	const start = await auth.social.start({ provider });
	const asked = new URL(start.url).searchParams;
	const state = asked.get('state') ?? '';
	// The server must sign the nonce this flow made: read it from the URL, or from the push.
	const pushed = where.fake.calls
		.filter(
			(call) => call.host === `idp-${provider}.test` && call.path === '/par',
		)
		.at(-1);
	const nonce = asked.get('nonce') ?? pushed?.form.get('nonce') ?? '';
	const server = where.servers[provider];
	if (server !== undefined) server.claims = { ...server.claims, nonce };
	return {
		start,
		callback: new URLSearchParams({ code, state }),
		run: () =>
			auth.social.complete({
				callback: new URLSearchParams({ code, state }),
				flow: start.flow,
			}),
	};
}

/** Watches `process.emitWarning`; restore when done. */
export function warnings() {
	return spyOn(process, 'emitWarning').mockImplementation(() => {});
}
