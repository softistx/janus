/**
 * The passkeys' shared setup, for the specs of `src/auth/passkeys/`: an
 * instance with a TOTP and passkeys, a fake `PasskeyVerifier` — the core
 * never depends on `@softistx/janus-passkeys` — a user signed in with an
 * active TOTP, and the session they hold. No case lives here.
 */

import type { UserEventListener } from '../src/auth/events';
import { janus } from '../src/auth/janus';
import type {
	PasskeyRefusalReason,
	PasskeyVerifier,
} from '../src/auth/passkeys/verifier';
import { createMemoryStores } from '../src/auth/port/memory';
import type { JanusStores } from '../src/auth/port/types';
import { codeAt, fromBase32, stepAt } from '../src/auth/totp';
import { fixedClock } from '../src/time/clock';
import { ada, bearer, hasher, password, person } from './auth';
import { key } from './second-factor';

/** What the fake browser answers: the credential it made, or a reason to refuse. */
export interface FakeResponse {
	readonly credentialId: string;
	readonly refuse?: PasskeyRefusalReason;
}

/** A verifier that records what it was asked, and accepts a `FakeResponse` made for the challenge it was given. */
export function fakeVerifier() {
	const calls = {
		options: [] as Parameters<PasskeyVerifier['registrationOptions']>[0][],
		verified: [] as Parameters<PasskeyVerifier['verifyRegistration']>[0][],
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
		async authenticationOptions() {
			throw new Error('not used by the registration flows');
		},
		async verifyAuthentication() {
			throw new Error('not used by the registration flows');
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
	} = {},
) {
	const clock = fixedClock(Date.UTC(2026, 8, 26));
	const store = options.store ?? createMemoryStores();
	const { verifier, calls } = fakeVerifier();
	const auth = janus({
		user: person,
		password: { login: 'email' },
		store,
		hasher,
		clock,
		secondFactor: { issuer: 'Clinic', keys: [{ id: 'k1', key: key(1) }] },
		passkeys: {
			rpId: 'example.test',
			rpName: 'Clinic',
			origins: ['https://app.example.test'],
			verifier,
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
	return { auth, store, clock, calls, verifier, codeOf };
}

/** Ada, signed in, then given an active TOTP: the session she holds is the one before it. */
export async function signedInWithTotp(context: ReturnType<typeof setup>) {
	const { auth, codeOf } = context;
	await auth.signUp({ ...ada, password });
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
	await auth.signUp({ ...ada, password });
	const signed = await auth.signIn({ email: ada.email, password });
	if (signed.status === 'secondFactor') throw new Error('unexpected challenge');
	return { user: signed.user };
}
