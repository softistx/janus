/** The device authorization endpoint (RFC 8628 §3.1): a client with no browser asks for a code pair. */

import { hashOAuthSecret, mintOAuthSecret } from '../../secrets';
import type { OAuthClientRecord } from '../../store/types';
import { DEVICE_GRANT } from '../../store/types';
import { MAX_DETAILS_BYTES } from '../authorization-details/parse';
import { assertDeviceDetailsStored } from '../authorization-details/stored';
import { checkTarget } from '../authorize-params';
import {
	authenticateClient,
	type OAuthClientCredentials,
} from '../client-auth';
import { assertClientGrant } from '../client-grants';
import { fail, OAuthError } from '../errors';
import type { ServerContext } from '../options';
import type { OAuthParams } from '../params';
import { requireDevice } from './options';
import { displayUserCode, generateUserCode, hashUserCode } from './user-code';

/** The device authorization response (RFC 8628 §3.2), as the endpoint will serialise it. */
export interface OAuthDeviceAuthorization {
	/** Secret: the client polls the token endpoint with it. */
	readonly device_code: string;
	/** What the user types, as `BCDF-GHJK`. */
	readonly user_code: string;
	readonly verification_uri: string;
	/** `verification_uri` with the code in it, for a QR code. Never approves by itself. */
	readonly verification_uri_complete: string;
	/** Seconds the codes live. */
	readonly expires_in: number;
	/** Seconds the client must wait between polls. */
	readonly interval: number;
}

/** How many user codes are drawn before a full table is suspected. */
const MAX_DRAWS = 5;

/** The client that may use the device grant (D7): it must list its URN, the device path alone reads `grantTypes`. */
export async function deviceClient(
	ctx: ServerContext,
	params: OAuthParams,
	credentials: OAuthClientCredentials | null,
): Promise<OAuthClientRecord> {
	const client = await authenticateClient(ctx, params, credentials);
	if (client === null) {
		throw new OAuthError('invalid_client', 'client authentication failed');
	}
	assertClientGrant(client, DEVICE_GRANT, fail);
	return client;
}

export async function authorizeDevice(
	ctx: ServerContext,
	params: OAuthParams,
	credentials: OAuthClientCredentials | null = null,
): Promise<OAuthDeviceAuthorization> {
	const device = requireDevice(ctx.device);
	const client = await deviceClient(ctx, params, credentials);
	// The same checks as `/par` (8 KiB, types, schema, the client's opt-in): a request body, not a URL.
	const { resourceUrl, scopes, authorizationDetails } = await checkTarget(
		ctx,
		params,
		fail,
		{ client, maxDetailsBytes: MAX_DETAILS_BYTES },
	);

	const { store } = ctx;
	if (store.insertDeviceAuthorization === undefined) {
		// resolveDevice checked it at wiring time: only a store that lost a method since gets here.
		throw new TypeError(
			'authorizeDevice: the store has no insertDeviceAuthorization() method',
		);
	}
	const now = ctx.clock.now();
	for (let draw = 0; draw < MAX_DRAWS; draw += 1) {
		// A fresh device code per draw too: a store that refuses on the device code (a collision) is answered by another draw.
		const deviceCode = mintOAuthSecret();
		const userCode = generateUserCode();
		const userCodeHash = hashUserCode(userCode);
		const stored = await store.insertDeviceAuthorization({
			deviceCodeHash: hashOAuthSecret(deviceCode),
			userCodeHash,
			clientId: client.id,
			resource: resourceUrl,
			scopes,
			...(authorizationDetails.length === 0 ? {} : { authorizationDetails }),
			intervalMs: device.intervalMs,
			lastPolledAt: null,
			status: 'pending',
			createdAt: now,
			expiresAt: new Date(now.getTime() + device.ttlMs),
			consumedAt: null,
		});
		if (stored !== true) continue;
		await assertDeviceDetailsStored(ctx, userCodeHash, authorizationDetails);
		const shown = displayUserCode(userCode);
		const complete = new URL(device.verificationUri);
		complete.searchParams.set('user_code', shown);
		return {
			device_code: deviceCode,
			user_code: shown,
			verification_uri: device.verificationUri,
			verification_uri_complete: complete.toString(),
			expires_in: Math.floor(device.ttlMs / 1000),
			interval: Math.ceil(device.intervalMs / 1000),
		};
	}
	throw new OAuthError(
		'temporarily_unavailable',
		'no free user code could be drawn: try again',
	);
}
