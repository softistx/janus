import { expect } from 'bun:test';
import { SocialError } from '@softistx/janus';
import {
	connectionServers,
	type ServerOptions,
} from '../src/connections/server';
import type { SocialFetch } from '../src/options';
import { rejection } from './oidc-server';

export const ISSUER = 'https://idp.acme.test';
export const DISCOVERY = `${ISSUER}/.well-known/openid-configuration`;
export const JWKS = `${ISSUER}/jwks?tenant=SECRET-TENANT`;
export const publicDns = async () => ['8.8.8.8'];
const jsonHeaders = { 'content-type': 'application/json' };

/** The discovery document of a healthy provider, with `over` merged on top. */
export function metadata(over: Record<string, unknown> = {}) {
	return {
		issuer: ISSUER,
		authorization_endpoint: `${ISSUER}/authorize`,
		token_endpoint: `${ISSUER}/token`,
		jwks_uri: JWKS,
		id_token_signing_alg_values_supported: ['RS256'],
		...over,
	};
}

export const answer = (body: unknown) => () =>
	new Response(typeof body === 'string' ? body : JSON.stringify(body), {
		headers: jsonHeaders,
	});

/** A `fetch` over a table of answers by exact URL; `calls` lists what was asked. */
export function routed(
	table: Record<string, () => Response | Promise<Response>>,
) {
	const calls: string[] = [];
	const fetchFake: SocialFetch = async (input) => {
		const url = String(input instanceof Request ? input.url : input);
		calls.push(url);
		const route = table[url];
		return route === undefined ? new Response('no', { status: 404 }) : route();
	};
	return { fetch: fetchFake, calls, table };
}

export function serversOver(
	table: Record<string, () => Response | Promise<Response>>,
	options: Omit<ServerOptions, 'fetch' | 'resolveHost'> = {},
) {
	const fake = routed(table);
	const servers = connectionServers({
		...options,
		fetch: fake.fetch,
		resolveHost: publicDns,
	});
	return { ...fake, servers };
}

/** The `reason` of the `PROVIDER_ERROR` a call ends with, after checking nothing leaks. */
export async function reasonOf(
	run: Promise<unknown>,
): Promise<string | undefined> {
	const error = await rejection(run);
	expect(error).toBeInstanceOf(SocialError);
	expect((error as SocialError).code).toBe('PROVIDER_ERROR');
	const text = JSON.stringify({
		message: (error as Error).message,
		context: { ...(error as object) },
	});
	expect(text).not.toContain('SECRET');
	expect(text).not.toContain('?');
	return (error as SocialError).reason;
}
