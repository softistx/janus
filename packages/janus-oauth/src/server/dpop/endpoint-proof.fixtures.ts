/** Specs only: a DPoP-enabled server, real ES256 keys and proofs for the token endpoint. */

import { fixedClock } from '@softistx/janus';
import { exportJWK, generateKeyPair, type JWK, SignJWT } from 'jose';
import {
	ada,
	clientId,
	codeOf,
	confidentialId,
	issuer,
	query,
	setup,
	tokenRequest,
} from '../../../test/flow';
import { createMemoryDPoPReplayCache } from '../../dpop/replay';
import { jwkThumbprint } from '../../dpop/thumbprint';
import type { DPoPRequest } from './endpoint-proof';

export const tokenUrl = `${issuer}/token`;

export interface Holder {
	readonly sign: (
		claims?: Record<string, unknown>,
		header?: Record<string, unknown>,
	) => Promise<string>;
	readonly jkt: string;
}

/** A client's DPoP key: signs proofs for the token endpoint. */
export async function holder(now: Date): Promise<Holder> {
	const { privateKey, publicKey } = await generateKeyPair('ES256', {
		extractable: true,
	});
	const jwk: JWK = await exportJWK(publicKey);
	return {
		jkt: await jwkThumbprint(jwk),
		sign: (claims = {}, header = {}) =>
			new SignJWT({
				htm: 'POST',
				htu: tokenUrl,
				jti: crypto.randomUUID(),
				iat: Math.floor(now.getTime() / 1000),
				...claims,
			})
				.setProtectedHeader({ alg: 'ES256', typ: 'dpop+jwt', jwk, ...header })
				.sign(privateKey),
	};
}

/** A token request carrying `proof`. */
export const dpopOf = (proof: string | null): DPoPRequest => ({
	proof,
	method: 'POST',
	url: tokenUrl,
});

/** The spec clock, and a replay cache that reads it. */
export function dpopClock() {
	const clock = fixedClock(Date.UTC(2026, 10, 3));
	return { clock, replay: createMemoryDPoPReplayCache(clock) };
}

/** `dpop: null` leaves DPoP unset on the server. */
export async function dpopSetup(
	overrides: Parameters<typeof setup>[0] = {},
	dpop: NonNullable<Parameters<typeof setup>[0]>['dpop'] | null = {},
) {
	const { clock, replay } = dpopClock();
	const env = setup({
		clock,
		...(dpop === null ? {} : { dpop: { replay, ...dpop } }),
		...overrides,
	});
	await env.ready;
	if (overrides.store !== undefined) {
		// A store of the spec's own holds no client yet: give it the public one.
		const client = await env.store.findClient(clientId);
		if (client !== null) await overrides.store.upsertClient(client);
	}
	const user = await env.auth.create(ada);
	/** Approves a request and answers its code. */
	const newCode = async (
		overrides: Readonly<Record<string, string | undefined>> = {},
	) => {
		const { requestId } = await env.oauth.authorize(query(overrides));
		const { redirectTo } = await env.oauth.approve(user, requestId);
		return codeOf(redirectTo);
	};
	// `setup` answers its own clock, not the `clock` it was given.
	const used = (overrides.clock ?? clock) as typeof clock;
	return {
		...env,
		clock: used,
		user,
		newCode,
		key: await holder(used.now()),
	};
}

export const codeRequest = tokenRequest;
export { confidentialId };
