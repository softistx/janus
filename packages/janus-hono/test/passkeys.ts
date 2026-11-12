/**
 * Passkeys' shared setup for the specs of `src/passkeys/*.spec.ts`: an
 * instance with a TOTP and passkeys over a fake `PasskeyVerifier` (no
 * browser, no WebAuthn library), the routes mounted under `/auth/passkeys`,
 * and the helpers that make a user with a TOTP, a session and a passkey.
 */

import {
	createMemoryStores,
	fixedClock,
	janus,
	type PasskeyVerifier,
	scryptHasher,
} from '@softistx/janus';
import { Hono } from 'hono';
import { z } from 'zod';
import { janusErrors } from '../src/errors';
import { passkeyRoutes } from '../src/passkeys/routes';
import type { PasskeyRoutesOptions } from '../src/passkeys/types';
import { cookieHeader, jar } from './social';
import { totpAt } from './totp';

export { cookieHeader, jar };

export const ada = { email: 'ada@example.test', name: 'Ada Lovelace' };
export const password = 'correct horse';
const MINUTE = 60_000;

/** A verifier that accepts what the fake browser answers for the challenge it was given. */
function fakeVerifier(): PasskeyVerifier {
	return {
		async registrationOptions(input) {
			return { challenge: input.challenge, rpId: input.rp.rpId };
		},
		async verifyRegistration(input) {
			const response = input.response as {
				credentialId?: string;
				challenge?: string;
			} | null;
			if (typeof response?.credentialId !== 'string') {
				return { ok: false, reason: 'malformed' };
			}
			if (response.challenge !== input.expectedChallenge) {
				return { ok: false, reason: 'challenge' };
			}
			return {
				ok: true,
				credentialId: response.credentialId,
				publicKey: `key-of-${response.credentialId}`,
				counter: 0,
				transports: ['internal'],
				aaguid: '00000000-0000-0000-0000-000000000000',
				backupEligible: true,
				backedUp: false,
			};
		},
		async authenticationOptions(input) {
			return {
				challenge: input.challenge,
				rpId: input.rp.rpId,
				allowCredentials: input.allow.map((one) => one.credentialId),
			};
		},
		async verifyAuthentication(input) {
			const response = input.response as {
				id?: string;
				challenge?: string;
			} | null;
			if (
				typeof response?.id !== 'string' ||
				response.id !== input.credential.credentialId ||
				response.challenge !== input.expectedChallenge
			) {
				return { ok: false, reason: 'challenge' };
			}
			return {
				ok: true,
				credentialId: input.credential.credentialId,
				counter: input.credential.counter + 1,
				backedUp: false,
				userVerified: true,
			};
		},
	};
}

export function setup(options: { routes?: PasskeyRoutesOptions } = {}) {
	const clock = fixedClock(Date.UTC(2026, 10, 6));
	const auth = janus({
		user: z.strictObject({ email: z.email(), name: z.string() }),
		password: { login: 'email' },
		store: createMemoryStores(),
		hasher: scryptHasher({ cost: 10 }),
		clock,
		secondFactor: {
			issuer: 'Clinic',
			keys: [{ id: 'k1', key: Buffer.alloc(32, 1).toString('base64') }],
		},
		devices: {
			keys: [{ id: 'd1', key: Buffer.alloc(32, 7).toString('base64') }],
		},
		passkeys: {
			rpId: 'example.test',
			rpName: 'Clinic',
			origins: ['https://app.example.test'],
			verifier: fakeVerifier(),
		},
	});
	const routes = new Hono().route(
		'/auth/passkeys',
		passkeyRoutes(auth, options.routes),
	);
	routes.onError(janusErrors());
	return { auth, clock, routes };
}

/**
 * Two user types over the same passkeys: `patient` (an e-mail, so a step-up)
 * and `staff` (a username, no step-up). With several types `janus()` puts
 * `passkeys`, `secondFactor` and `stepUp` under each type's name.
 */
export function severalTypes() {
	const clock = fixedClock(Date.UTC(2026, 10, 6));
	return {
		clock,
		auth: janus({
			users: {
				patient: {
					schema: z.strictObject({ email: z.email(), name: z.string() }),
					password: { login: 'email' },
				},
				staff: {
					schema: z.strictObject({ username: z.string() }),
					password: { login: 'username' },
				},
			},
			store: createMemoryStores(),
			hasher: scryptHasher({ cost: 10 }),
			clock,
			secondFactor: {
				issuer: 'Clinic',
				keys: [{ id: 'k1', key: Buffer.alloc(32, 1).toString('base64') }],
			},
			passkeys: {
				rpId: 'example.test',
				rpName: 'Clinic',
				origins: ['https://app.example.test'],
				verifier: fakeVerifier(),
			},
		}),
	};
}

export type Context = ReturnType<typeof setup>;

export const json = (body: unknown, cookie?: string) => ({
	method: 'POST',
	headers: {
		'content-type': 'application/json',
		...(cookie === undefined ? {} : { cookie }),
	},
	body: JSON.stringify(body),
});

export const at = (cookie: string, method = 'GET') => ({
	method,
	headers: { cookie },
});

/** Ada, signed up, signed in and given an active TOTP; her cookie is the session from before it. */
export async function withTotp({ auth, clock }: Context) {
	await auth.signUp({ ...ada, password });
	const signed = await auth.signIn({ email: ada.email, password });
	if (signed.status === 'secondFactor') throw new Error('no TOTP yet');
	// A second factor needs a proved e-mail.
	await auth.verifyEmail.confirm(
		(await auth.verifyEmail.send(signed.user)).token,
	);
	const { secret } = await auth.secondFactor.enroll(signed.user);
	await auth.secondFactor.activate(
		signed.user,
		totpAt(secret, clock.now().getTime()),
	);
	return {
		user: signed.user,
		secret,
		cookie: `${auth.cookie.name}=${signed.token}`,
	};
}

/** The browser's answer to a registration's options, for `credentialId`. */
export const registration = (challenge: string, credentialId: string) => ({
	challenge,
	credentialId,
});

/** The browser's answer to assertion options. */
export const assertionOf = (
	options: Readonly<Record<string, unknown>> | undefined,
	id: string,
) => ({ id, challenge: String(options?.['challenge']) });

/** Registers `credentialId` through the routes, as the page would. */
export async function registerThrough(
	{ routes }: Context,
	cookie: string,
	credentialId = 'cred-1',
	name = 'Laptop',
) {
	const options = await routes.request(
		'/auth/passkeys/registration-options',
		json({}, cookie),
	);
	const { challenge } = (await options.json()) as { challenge: string };
	return routes.request(
		'/auth/passkeys',
		json(
			{ challenge, response: registration(challenge, credentialId), name },
			cookie,
		),
	);
}

export { MINUTE };
