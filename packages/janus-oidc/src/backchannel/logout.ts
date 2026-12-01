/** `backchannelLogout`: one logout token per affected client, delivered to its registered URI. */

import type {
	OAuthClientInfo,
	OAuthClientLookup,
	SigningKeyStore,
} from '@softistx/janus-oauth';
import { currentKey } from '../id-token/sign';
import type {
	OidcBackchannelLogoutRequest,
	OidcBackchannelLogoutResult,
} from '../types';
import { type DeliveryContext, deliver } from './deliver';
import { signLogoutToken } from './token';

/** Data only: what the function reads, validated once at wiring. */
export interface BackchannelContext extends DeliveryContext {
	readonly lifetimeMs: number;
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
	} catch (error) {
		return { error: error instanceof Error ? error.message : String(error) };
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
			error: 'the stored backchannel_logout_uri is not an https: URL',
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
			issuedAt: new Date(),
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
	} catch (error) {
		return {
			clientId,
			outcome: 'failed',
			error: error instanceof Error ? error.message : String(error),
			attempts: 0,
		};
	}
}

/**
 * Sends a logout token to each client of `request.clientIds` that registered a
 * `backchannel_logout_uri`, all at once. One client's failure is its own
 * result, never a throw. Rejects only for a wrong request (`TypeError`) or a
 * server with no current signing key (`NoSigningKeyError`), which no client caused.
 */
export async function backchannelLogout(
	ctx: BackchannelContext,
	oauth: OAuthClientLookup & { readonly issuer: string },
	keys: SigningKeyStore,
	request: OidcBackchannelLogoutRequest,
): Promise<readonly OidcBackchannelLogoutResult[]> {
	assertRequest(request);
	const key = await currentKey(keys, new Date());
	return Promise.all(
		[...new Set(request.clientIds)].map((clientId) =>
			logoutOne(ctx, oauth, key, request, clientId),
		),
	);
}
