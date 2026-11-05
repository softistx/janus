/**
 * Microsoft's multi-tenant issuer.
 *
 * For `common`, `organizations` and `consumers`, the discovery document's
 * issuer is the template `https://login.microsoftonline.com/{tenantid}/v2.0`,
 * and the ID token's `iss` carries the signed-in account's own tenant. A
 * strict issuer check (oauth4webapi's, rightly) can match neither, so this
 * package reads no discovery document for Microsoft: the endpoints are fixed,
 * and the issuer is built from the ID token's `tid` claim *before*
 * oauth4webapi checks `iss` against it. A GUID tenant or `consumers` is also
 * held to the tenant it names.
 */

import type * as oauth from 'oauth4webapi';
import { providerError } from './failure';

const LOGIN = 'https://login.microsoftonline.com';
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DOMAIN =
	/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/i;

/** The tenant Microsoft gives every personal (consumer) account. */
export const CONSUMERS_TENANT = '9188040d-6c67-4c5b-b112-36a304b66dad';

/** Whether `tenant` is a name Microsoft's endpoints take. */
export function isTenant(tenant: string): boolean {
	return (
		tenant === 'common' ||
		tenant === 'organizations' ||
		tenant === 'consumers' ||
		GUID.test(tenant) ||
		DOMAIN.test(tenant)
	);
}

/** The server for `tenant`: fixed endpoints, and the issuer left as Microsoft's template. */
export function serverOf(tenant: string): oauth.AuthorizationServer {
	const base = `${LOGIN}/${tenant}/oauth2/v2.0`;
	return {
		issuer: `${LOGIN}/{tenantid}/v2.0`,
		authorization_endpoint: `${base}/authorize`,
		token_endpoint: `${base}/token`,
		token_endpoint_auth_methods_supported: ['client_secret_post'],
	};
}

/** The tenant id an ID token claims (its payload read unverified; `iss` is checked later, against it). */
function tenantOf(idToken: string): string | undefined {
	const payload = idToken.split('.')[1];
	if (payload === undefined) return undefined;
	try {
		const claims = JSON.parse(
			Buffer.from(payload, 'base64url').toString('utf8'),
		) as { tid?: unknown };
		return typeof claims.tid === 'string' && GUID.test(claims.tid)
			? claims.tid.toLowerCase()
			: undefined;
	} catch {
		return undefined;
	}
}

/** Whether the account's tenant is one `tenant` lets in; `pinned` is a domain's resolved tenant id. */
function admits(
	tenant: string,
	tid: string,
	pinned: string | undefined,
): boolean {
	if (tenant === 'consumers') return tid === CONSUMERS_TENANT;
	if (tenant === 'organizations') return tid !== CONSUMERS_TENANT;
	if (GUID.test(tenant)) return tid === tenant.toLowerCase();
	if (pinned !== undefined) return tid === pinned;
	return true;
}

/**
 * Resolves a domain tenant to its tenant id, once: the GUID in the issuer of
 * `<domain>/v2.0/.well-known/openid-configuration`. **Only a success is
 * kept.** Any other tenant name resolves to `undefined` and asks nothing.
 */
export function resolveTenant(
	tenant: string,
	fetchWith: (url: string, init: RequestInit) => Promise<Response>,
): () => Promise<string | undefined> {
	if (
		tenant === 'common' ||
		tenant === 'organizations' ||
		tenant === 'consumers' ||
		GUID.test(tenant)
	) {
		return async () => undefined;
	}
	let found: string | undefined;
	return async () => {
		if (found !== undefined) return found;
		const answer = await fetchWith(
			`${LOGIN}/${tenant}/v2.0/.well-known/openid-configuration`,
			{ redirect: 'manual' },
		);
		const body = answer.ok
			? ((await answer.json().catch(() => null)) as { issuer?: unknown } | null)
			: null;
		const guid =
			typeof body?.issuer === 'string'
				? /^https:\/\/login\.microsoftonline\.com\/([^/]+)\/v2\.0$/.exec(
						body.issuer,
					)?.[1]
				: undefined;
		if (guid === undefined || !GUID.test(guid)) {
			throw providerError('the tenant lookup', 'refused');
		}
		found = guid.toLowerCase();
		return found;
	};
}

/**
 * The server to validate the token response against: the same endpoints, with
 * the issuer of the tenant the ID token names. An answer that is not a
 * success is left to oauth4webapi to report.
 */
export async function serverForTokens(
	tenant: string,
	pinned: () => Promise<string | undefined>,
	server: oauth.AuthorizationServer,
	answer: Response,
): Promise<oauth.AuthorizationServer> {
	if (answer.status !== 200) return server;
	const body = (await answer.json().catch(() => null)) as {
		id_token?: unknown;
	} | null;
	const tid =
		typeof body?.id_token === 'string' ? tenantOf(body.id_token) : undefined;
	if (tid === undefined || !admits(tenant, tid, await pinned())) {
		throw providerError('the ID token', 'refused');
	}
	return { ...server, issuer: `${LOGIN}/${tid}/v2.0` };
}
