/**
 * What the compiler refuses in the passkey surface, measured: each
 * `@ts-expect-error` below is a plausible mistake, and fails the typecheck
 * the day it compiles. The last block must keep compiling.
 */

import {
	createMemoryStores,
	janus,
	type PasskeyVerifier,
	scryptHasher,
} from '@softistx/janus';
import { z } from 'zod';
import { type PasskeyResolvers, passkeyResolvers } from '../../src/index';

declare const verifier: PasskeyVerifier;

const keys = [{ id: 'k1', key: 'a'.repeat(44) }] as const;

const withPasskeys = janus({
	user: z.strictObject({ email: z.email(), name: z.string() }),
	password: { login: 'email' },
	store: createMemoryStores(),
	hasher: scryptHasher(),
	secondFactor: { issuer: 'Clinic', keys },
	passkeys: {
		rpId: 'example.test',
		rpName: 'Clinic',
		origins: ['https://app.example.test'],
		verifier,
	},
});

const withFirstFactor = janus({
	user: z.strictObject({ email: z.email(), name: z.string() }),
	password: { login: 'email' },
	store: createMemoryStores(),
	hasher: scryptHasher(),
	secondFactor: { issuer: 'Clinic', keys },
	passkeys: {
		rpId: 'example.test',
		rpName: 'Clinic',
		origins: ['https://app.example.test'],
		verifier,
		firstFactor: true,
	},
});

const firstFactorOnly = janus({
	user: z.strictObject({ email: z.email(), name: z.string() }),
	password: { login: 'email' },
	store: createMemoryStores(),
	hasher: scryptHasher(),
	passkeys: {
		rpId: 'example.test',
		rpName: 'Clinic',
		origins: ['https://app.example.test'],
		verifier,
		firstFactor: true,
	},
});

const withoutPasskeys = janus({
	user: z.strictObject({ email: z.email(), name: z.string() }),
	password: { login: 'email' },
	store: createMemoryStores(),
	hasher: scryptHasher(),
	secondFactor: { issuer: 'Clinic', keys },
});

const several = janus({
	users: {
		patient: {
			schema: z.strictObject({ email: z.email() }),
			password: { login: 'email' },
		},
		staff: {
			schema: z.strictObject({ username: z.string() }),
			password: { login: 'username' },
		},
	},
	store: createMemoryStores(),
	hasher: scryptHasher(),
	secondFactor: { issuer: 'Clinic', keys },
	passkeys: {
		rpId: 'example.test',
		rpName: 'Clinic',
		origins: ['https://app.example.test'],
		verifier,
	},
});

export function passkeys() {
	// 46. An instance whose `janus()` was given no `passkeys`.
	// @ts-expect-error — `auth.passkeys` and `auth.secondFactor.confirmPasskey` are absent: configure `passkeys`.
	passkeyResolvers({ auth: withoutPasskeys });

	// 47. No `auth` at all.
	// @ts-expect-error — `auth` is required: the resolvers call `auth.passkeys`.
	passkeyResolvers({});

	// 48. A `device` of the wrong shape.
	// @ts-expect-error — `device` is `true` or the device cookie's options.
	passkeyResolvers({ auth: withPasskeys, device: 'yes' });

	// 49. Several user types, none named: the surface is under each type.
	// @ts-expect-error — `type` is required when the passkeys live on `auth.<type>`.
	passkeyResolvers({ auth: several });

	// 50. A user type the instance does not know.
	// @ts-expect-error — `auth.nurse` is absent: name a configured user type.
	passkeyResolvers({ auth: several, type: 'nurse' });

	// 51. `firstFactor` on an instance whose `passkeys` has no `firstFactor: true`.
	// @ts-expect-error — `passkeys.signInOptions` and `passkeys.signIn` are absent from its type.
	passkeyResolvers({ auth: withPasskeys, firstFactor: true });

	// 52. A function of the context that answers something else than an instance.
	// @ts-expect-error — `auth` as a function answers the instance (or null), not a string.
	passkeyResolvers({ auth: (ctx: { host: string }) => ctx.host });

	// 53. A `signInGuard` that is not a function.
	passkeyResolvers({
		auth: withFirstFactor,
		firstFactor: true,
		// @ts-expect-error — `signInGuard` is `(user, ctx) => void | Promise<void>`.
		signInGuard: 'no',
	});
}

// ── And the shapes that MUST keep compiling ─────────────────────────────────

export function allowed() {
	return [
		passkeyResolvers({ auth: withPasskeys }),
		passkeyResolvers({ auth: withPasskeys, type: 'user' }),
		passkeyResolvers({ auth: withPasskeys, answerToken: true, device: true }),
		passkeyResolvers({ auth: withPasskeys, device: { sameSite: 'Strict' } }),
		passkeyResolvers({ auth: several, type: 'staff' }),
		passkeyResolvers({ auth: withFirstFactor, firstFactor: true }),
		passkeyResolvers({ auth: firstFactorOnly, firstFactor: true }),
		passkeyResolvers({
			auth: (ctx: { host: string }) => (ctx.host === '' ? withPasskeys : null),
		}),
		passkeyResolvers({
			auth: async (ctx: { host: string }) =>
				ctx.host === '' ? withFirstFactor : undefined,
			firstFactor: true,
			answerToken: true,
		}),
	];
}

// ── `firstFactor: true` narrows the sign-in fields to defined (#682) ────────

declare const parent: unknown;
declare const ctx: { readonly request?: Request };

export function resolvedWithFirstFactor() {
	const on = passkeyResolvers({ auth: withFirstFactor, firstFactor: true });
	// Defined: callable with no guard.
	const options = on.Query.passkeySignInOptions(parent, {}, ctx);
	const signedIn = on.Mutation.passkeySignIn(
		parent,
		{ challenge: 'c', assertion: 'a' },
		ctx,
	);
	return [options, signedIn];
}

export function stillOptionalWithout() {
	const off = passkeyResolvers({ auth: withPasskeys });
	// @ts-expect-error — without `firstFactor: true` the field may be absent.
	off.Query.passkeySignInOptions(parent, {}, ctx);
	// @ts-expect-error — without `firstFactor: true` the field may be absent.
	off.Mutation.passkeySignIn(parent, { challenge: 'c', assertion: 'a' }, ctx);
	// The map stays assignable to the wide `PasskeyResolvers`.
	const wide: PasskeyResolvers = passkeyResolvers({
		auth: withFirstFactor,
		firstFactor: true,
	});
	return wide;
}
