/**
 * Two janus instances for the specs of `copyCredentials`: an old one and a new
 * one, each with its own store, sealing key, relying party and fake
 * verifier, as two deployments would have. No case lives here.
 */

import {
	ada,
	bearer,
	hasher,
	password,
	person,
	signUpProved,
} from '../../../test/auth';
import { answer, fakeVerifier } from '../../../test/passkeys';
import { key } from '../../../test/second-factor';
import { fakeProvider } from '../../../test/social';
import { fixedClock } from '../../time/clock';
import type { UserEvent } from '../events';
import { janus } from '../janus';
import { createMemoryStores } from '../port/memory';
import type { JanusStores } from '../port/types';
import { codeAt, fromBase32, stepAt } from '../totp';

export const OLD_RP = 'old.example.test';
export const NEW_RP = 'new.example.test';
export const OTHER_PASSWORD = 'another horse';

export const googleAda = {
	provider: 'google',
	accountId: 'google-ada',
	email: ada.email,
	emailVerified: true,
	name: ada.name,
} as const;

interface InstanceOptions {
	readonly rpId: string;
	readonly sealing: { id: string; key: string };
	readonly firstFactor?: boolean;
	readonly legacy?: readonly string[];
	readonly passkeys?: boolean;
	readonly totp?: boolean;
	readonly social?: boolean;
	readonly maxPerUser?: number;
	readonly store?: JanusStores;
	readonly events?: (event: UserEvent) => void;
}

export function instance(
	clock: ReturnType<typeof fixedClock>,
	options: InstanceOptions,
) {
	const store = options.store ?? createMemoryStores();
	const { verifier, calls } = fakeVerifier();
	const google = fakeProvider('google');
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
						keys: [options.sealing] as [typeof options.sealing],
					},
				}),
		...(options.passkeys === false
			? {}
			: {
					passkeys: {
						rpId: options.rpId,
						rpName: 'Clinic',
						origins: [`https://${options.rpId}`],
						verifier,
						...(options.firstFactor === true ? { firstFactor: true } : {}),
						...(options.maxPerUser === undefined
							? {}
							: { maxPerUser: options.maxPerUser }),
						...(options.legacy === undefined
							? {}
							: {
									legacyRpIds: options.legacy.map((rpId) => ({
										rpId,
										origins: [`https://${rpId}`] as [string],
									})),
								}),
					},
				}),
		...(options.social === false
			? {}
			: {
					social: {
						providers: { google: google.provider },
						signUp: false,
					},
				}),
		...(options.events === undefined ? {} : { events: options.events }),
	} as never) as unknown as Auth;
	const codeOf = (secret: string, drift = 0) =>
		codeAt(fromBase32(secret), stepAt(clock.now()) + drift);
	return { auth, store, verifier, calls, google, codeOf, clock };
}

// The specs drive the full surface; the typed surface is narrower than the
// configuration this builds at run time.
// biome-ignore lint/suspicious/noExplicitAny: the surface depends on the wiring
type Auth = any;
export type Instance = ReturnType<typeof instance>;

/** The old instance, the new one, and the clock they share. */
export function world(
	options: {
		readonly neo?: Partial<InstanceOptions>;
		readonly old?: Partial<InstanceOptions>;
	} = {},
) {
	const clock = fixedClock(Date.UTC(2026, 11, 15));
	const old = instance(clock, {
		rpId: OLD_RP,
		sealing: { id: 'k1', key: key(1) },
		...options.old,
	});
	const neo = instance(clock, {
		rpId: NEW_RP,
		sealing: { id: 'n1', key: key(2) },
		legacy: [OLD_RP],
		...options.neo,
	});
	return { old, neo, clock };
}

/**
 * Ada on the old instance: a password, an active TOTP with its recovery
 * codes, one passkey (`cred-old`) and a Google link.
 */
export async function oldAda(old: Instance, credentialId = 'cred-old') {
	const { user } = await signUpProved(old.auth, { ...ada, password });
	const signed = await old.auth.signIn({ email: ada.email, password });
	const { secret } = await old.auth.secondFactor.enroll(signed.user);
	const { recoveryCodes } = await old.auth.secondFactor.activate(
		signed.user,
		old.codeOf(secret),
	);
	old.clock.advance(30_000);
	const current = await old.auth.authenticate(bearer(signed.token));
	const { challenge } = await old.auth.passkeys.registrationOptions(
		signed.user,
	);
	await old.auth.passkeys.register(current, {
		challenge,
		response: answer(challenge, credentialId),
		name: 'Old laptop',
	});
	await old.store.socialLinks?.insertSocialLink({
		provider: googleAda.provider,
		accountId: googleAda.accountId,
		userId: user.id,
		email: ada.email,
		createdAt: old.clock.now(),
	});
	return { user, secret, recoveryCodes, credentialId };
}

/** A user of the new instance, with a password of their own. */
export async function newAda(neo: Instance, email: string = ada.email) {
	const { user } = await signUpProved(neo.auth, {
		email,
		name: 'Ada Lovelace',
		password: OTHER_PASSWORD,
	});
	return { user };
}
