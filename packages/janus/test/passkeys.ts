/**
 * The passkeys' shared setup, for the specs of `src/auth/passkeys/`: an
 * instance with a TOTP and passkeys, a fake `PasskeyVerifier` — the core
 * never depends on `@softistx/janus-passkeys` — a user signed in with an
 * active TOTP, and the session they hold. No case lives here.
 */

import type { AnyUser } from '../src/auth/context';
import type { UserEventListener } from '../src/auth/events';
import { janus } from '../src/auth/janus';
import type {
	PasskeyRefusalReason,
	PasskeyVerifier,
} from '../src/auth/passkeys/verifier';
import { createMemoryStores } from '../src/auth/port/memory';
import type { JanusStores } from '../src/auth/port/types';
import { codeAt, fromBase32, stepAt } from '../src/auth/totp';
import type { PasskeyFirstFactorApi } from '../src/auth/types';
import { fixedClock } from '../src/time/clock';
import {
	ada,
	bearer,
	hasher,
	password,
	person,
	signUpProved,
	unprove,
} from './auth';
import { key } from './second-factor';

/** What the fake browser answers: the credential it made, or a reason to refuse. */
export interface FakeResponse {
	readonly credentialId: string;
	readonly refuse?: PasskeyRefusalReason;
}

/**
 * What the fake browser answers to `navigator.credentials.get`: `id` is the
 * credential's, `challenge` the one in the options, and `counter` the one
 * the authenticator reports (the stored one plus one when absent).
 */
export interface FakeAssertion {
	readonly id: string;
	readonly challenge: string;
	readonly counter?: number;
	readonly backedUp?: boolean;
	/** Whether the authenticator verified the user; true when absent. */
	readonly userVerified?: boolean;
	readonly refuse?: PasskeyRefusalReason;
}

/** A verifier that records what it was asked, and accepts a `FakeResponse` made for the challenge it was given. */
export function fakeVerifier() {
	const calls = {
		options: [] as Parameters<PasskeyVerifier['registrationOptions']>[0][],
		verified: [] as Parameters<PasskeyVerifier['verifyRegistration']>[0][],
		assertionOptions: [] as Parameters<
			PasskeyVerifier['authenticationOptions']
		>[0][],
		assertions: [] as Parameters<PasskeyVerifier['verifyAuthentication']>[0][],
	};
	const verifier: PasskeyVerifier = {
		async registrationOptions(input) {
			calls.options.push(input);
			return { challenge: input.challenge, rpId: input.rp.rpId };
		},
		async verifyRegistration(input) {
			calls.verified.push(input);
			const response = input.response as Partial<FakeResponse> & {
				challenge?: string;
			};
			if (typeof response?.credentialId !== 'string') {
				return { ok: false, reason: 'malformed' };
			}
			if (response.refuse !== undefined) {
				return { ok: false, reason: response.refuse };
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
			calls.assertionOptions.push(input);
			return {
				challenge: input.challenge,
				rpId: input.rp.rpId,
				allowCredentials: input.allow.map((one) => one.credentialId),
			};
		},
		async verifyAuthentication(input) {
			calls.assertions.push(input);
			const response = input.response as Partial<FakeAssertion> | null;
			if (typeof response?.id !== 'string') {
				return { ok: false, reason: 'malformed' };
			}
			if (response.refuse !== undefined) {
				return { ok: false, reason: response.refuse };
			}
			if (
				response.id !== input.credential.credentialId ||
				response.challenge !== input.expectedChallenge
			) {
				return { ok: false, reason: 'challenge' };
			}
			return {
				ok: true,
				credentialId: input.credential.credentialId,
				counter: response.counter ?? input.credential.counter + 1,
				backedUp: response.backedUp ?? false,
				userVerified: response.userVerified ?? true,
			};
		},
	};
	return { verifier, calls };
}

/** What the browser answers to `options`, for the credential `credentialId`. */
export const answer = (
	challenge: string,
	credentialId: string,
	extra: Partial<FakeResponse> = {},
) => ({ challenge, credentialId, ...extra });

export function setup(
	options: {
		store?: JanusStores;
		events?: UserEventListener;
		freshWithin?: '10m' | '1h';
		maxPerUser?: number;
		/** `passkeys.firstFactor`: a passkey signs in alone. */
		firstFactor?: boolean;
		userVerification?: 'required' | 'preferred' | 'discouraged';
		/** `false` leaves `secondFactor` out: passkeys alone, nothing sealed. */
		totp?: boolean;
		/** The sealing keys, the first one seals: another list rotates them. */
		keys?: readonly { id: string; key: string }[];
		/** Another instance over this one's store, clock and verifier. */
		like?: {
			readonly store: JanusStores;
			readonly clock: ReturnType<typeof fixedClock>;
			readonly verifier: PasskeyVerifier;
			readonly calls: ReturnType<typeof fakeVerifier>['calls'];
		};
	} = {},
) {
	const clock = options.like?.clock ?? fixedClock(Date.UTC(2026, 8, 26));
	const store = options.like?.store ?? options.store ?? createMemoryStores();
	const { verifier, calls } = options.like ?? fakeVerifier();
	const keys = options.keys ?? [{ id: 'k1', key: key(1) }];
	const auth = janus({
		user: person,
		password: { login: 'email' },
		store,
		hasher,
		clock,
		...(options.totp === false
			? {}
			: {
					secondFactor: {
						issuer: 'Clinic',
						keys: keys as [(typeof keys)[number], ...(typeof keys)[number][]],
					},
				}),
		passkeys: {
			rpId: 'example.test',
			rpName: 'Clinic',
			origins: ['https://app.example.test'],
			verifier,
			...(options.userVerification === undefined
				? {}
				: { userVerification: options.userVerification }),
			...(options.firstFactor === undefined
				? {}
				: { firstFactor: options.firstFactor }),
			...(options.maxPerUser === undefined
				? {}
				: { maxPerUser: options.maxPerUser }),
			...(options.freshWithin === undefined
				? {}
				: { freshWithin: options.freshWithin }),
		},
		...(options.events === undefined ? {} : { events: options.events }),
	});
	const codeOf = (secret: string) =>
		codeAt(fromBase32(secret), stepAt(clock.now()));
	// `firstFactor` is a run-time boolean here, so the type cannot see the two
	// first-factor flows; the specs that turn it on call them.
	return {
		auth: auth as typeof auth & PasskeyFirstFactorApi<AnyUser>,
		store,
		clock,
		calls,
		verifier,
		codeOf,
	};
}

/** Ada, signed in, then given an active TOTP: the session she holds is the one before it. */
export async function signedInWithTotp(context: ReturnType<typeof setup>) {
	const { auth, codeOf } = context;
	// A second factor needs a proved e-mail.
	await signUpProved(auth, { ...ada, password });
	const signed = await auth.signIn({ email: ada.email, password });
	if (signed.status === 'secondFactor') throw new Error('no TOTP yet');
	const { secret } = await auth.secondFactor.enroll(signed.user);
	await auth.secondFactor.activate(signed.user, codeOf(secret));
	const current = await auth.authenticate(bearer(signed.token));
	if (current === null) throw new Error('expected a session');
	return { user: signed.user, current, secret };
}

/** Ada, signed in, with no TOTP: a user a passkey must be refused for. */
export async function signedInWithoutTotp(context: ReturnType<typeof setup>) {
	const { auth } = context;
	await signUpProved(auth, { ...ada, password });
	const signed = await auth.signIn({ email: ada.email, password });
	if (signed.status === 'secondFactor') throw new Error('unexpected challenge');
	return { user: signed.user };
}

/** The browser's answer to the assertion `options` of a challenge. */
export const assertion = (
	options: Readonly<Record<string, unknown>> | undefined,
	id: string,
	extra: Partial<FakeAssertion> = {},
): FakeAssertion => ({
	id,
	challenge: String(options?.['challenge']),
	...extra,
});

/** Options asked for, and the answer a browser would give. */
export async function begin(
	context: ReturnType<typeof setup>,
	user: { readonly id: string },
	credentialId = 'cred-1',
) {
	const { challenge } = await context.auth.passkeys.registrationOptions(user);
	return { challenge, response: answer(challenge, credentialId) };
}

/** Ada with an active TOTP and one registered passkey, `credentialId`. */
export async function withPasskey(
	context: ReturnType<typeof setup>,
	credentialId = 'cred-1',
	options: { readonly unproved?: boolean } = {},
) {
	const base = await signedInWithTotp(context);
	const { auth } = context;
	const { challenge } = await auth.passkeys.registrationOptions(base.user);
	await auth.passkeys.register(base.current, {
		challenge,
		response: answer(challenge, credentialId),
		name: 'Laptop',
	});
	// A passkey on an account whose e-mail is not proved: only legacy data now.
	if (options.unproved === true) await unprove(context.store, base.user.id);
	return { ...base, credentialId };
}

/** `signIn`'s challenge for a user with a second factor. */
export async function secondFactorChallenge(
	auth: ReturnType<typeof setup>['auth'],
) {
	const result = await auth.signIn({ email: ada.email, password });
	if (result.status !== 'secondFactor') throw new Error('expected a challenge');
	return result;
}
