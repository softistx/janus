/** `backchannelLogout`: one logout token per affected client, delivered to its registered URI. */

import type {
	OAuthClientInfo,
	OAuthClientLookup,
	SigningKeyStore,
} from '@softistx/janus-oauth';
import { currentKey } from '../id-token/sign';
import { type DeliveryContext, deliver } from './deliver';
import { signLogoutToken } from './token';
import type {
	OidcBackchannelLogoutRequest,
	OidcBackchannelLogoutResult,
} from './types';

/** Data only: what the function reads, validated once at wiring. */
export interface BackchannelContext extends DeliveryContext {
	readonly lifetimeMs: number;
	/** How many clients are sent a token at the same time. */
	readonly concurrency: number;
	readonly now: () => Date;
}

function assertRequest(request: OidcBackchannelLogoutRequest): void {
	const text = (value: unknown) => typeof value === 'string' && value !== '';
	if (!text(request.subject)) {
		throw new TypeError(
			'backchannelLogout: subject must be the non-empty id of the user',
		);
	}
	if (request.sid !== undefined && !text(request.sid)) {
		throw new TypeError('backchannelLogout: sid must be a non-empty string');
	}
	if (!Array.isArray(request.clientIds) || !request.clientIds.every(text)) {
		throw new TypeError(
			'backchannelLogout: clientIds must be a list of client ids',
		);
	}
}

/** The client, `null` when unknown, or the reason it could not be read. */
async function lookup(
	oauth: OAuthClientLookup,
	clientId: string,
): Promise<OAuthClientInfo | null | { readonly error: string }> {
	try {
		return await oauth.client(clientId);
	} catch {
		return { error: 'store' };
	}
}

/** A stored URI is re-checked: a store may hold one that registration never saw. */
function isHttps(uri: string): boolean {
	try {
		const url = new URL(uri);
		return (
			url.protocol === 'https:' && url.username === '' && url.password === ''
		);
	} catch {
		return false;
	}
}

async function logoutOne(
	ctx: BackchannelContext,
	oauth: OAuthClientLookup & { readonly issuer: string },
	key: Awaited<ReturnType<typeof currentKey>>,
	request: OidcBackchannelLogoutRequest,
	clientId: string,
): Promise<OidcBackchannelLogoutResult> {
	const client = await lookup(oauth, clientId);
	if (client === null) {
		return {
			clientId,
			outcome: 'skipped',
			reason: 'unknownClient',
			attempts: 0,
		};
	}
	if ('error' in client) {
		return { clientId, outcome: 'failed', error: client.error, attempts: 0 };
	}
	const uri = client.backchannelLogoutUri;
	if (uri === undefined) {
		return { clientId, outcome: 'skipped', reason: 'noUri', attempts: 0 };
	}
	if (!isHttps(uri)) {
		return {
			clientId,
			outcome: 'failed',
			error: 'invalid uri',
			attempts: 0,
		};
	}
	if (
		client.backchannelLogoutSessionRequired === true &&
		request.sid === undefined
	) {
		return { clientId, outcome: 'skipped', reason: 'sidRequired', attempts: 0 };
	}
	try {
		const token = await signLogoutToken(key, {
			issuer: oauth.issuer,
			clientId,
			subject: request.subject,
			...(request.sid === undefined ? {} : { sid: request.sid }),
			issuedAt: ctx.now(),
			lifetimeMs: ctx.lifetimeMs,
		});
		const sent = await deliver(ctx, uri, token);
		return {
			clientId,
			outcome: sent.delivered ? 'delivered' : 'failed',
			attempts: sent.attempts,
			...(sent.status === undefined ? {} : { status: sent.status }),
			...(sent.error === undefined ? {} : { error: sent.error }),
		};
	} catch {
		return { clientId, outcome: 'failed', error: 'signing', attempts: 0 };
	}
}

/** `work` over `items` with at most `limit` running at once; the results keep the order of `items`. */
async function pooled<T, R>(
	items: readonly T[],
	limit: number,
	work: (item: T) => Promise<R>,
): Promise<R[]> {
	const results = new Array<R>(items.length);
	let next = 0;
	const worker = async () => {
		while (next < items.length) {
			const index = next++;
			results[index] = await work(items[index] as T);
		}
	};
	await Promise.all(
		Array.from({ length: Math.min(limit, items.length) }, worker),
	);
	return results;
}

/**
 * Sends a logout token to each client of `request.clientIds` that registered a
 * `backchannel_logout_uri`, `ctx.concurrency` at a time. One client's failure
 * is its own result, never a throw. Rejects only for a wrong request
 * (`TypeError`) or a server with no current signing key (`NoSigningKeyError`),
 * which no client caused.
 */
export async function backchannelLogout(
	ctx: BackchannelContext,
	oauth: OAuthClientLookup & { readonly issuer: string },
	keys: SigningKeyStore,
	request: OidcBackchannelLogoutRequest,
): Promise<readonly OidcBackchannelLogoutResult[]> {
	assertRequest(request);
	const key = await currentKey(keys, ctx.now());
	return pooled([...new Set(request.clientIds)], ctx.concurrency, (clientId) =>
		logoutOne(ctx, oauth, key, request, clientId),
	);
}
