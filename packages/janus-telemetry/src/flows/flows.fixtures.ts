import { createHmac } from 'node:crypto';
import {
	createMemoryApiKeys,
	createMemoryStores,
	janus,
	type SocialIdentity,
	type SocialProvider,
	scryptHasher,
} from '@softistx/janus';
import { z } from 'zod';
import { instrumentJanus } from './index';

export const email = 'ada@example.test';
export const password = 'correct horse battery';

/** Two user types, traced, over memory stores whose `findUserByLogin` fails while `outage.on`. */
export function setup() {
	const stores = createMemoryStores();
	const outage = { on: false };
	const find = stores.users.findUserByLogin.bind(stores.users);
	const auth = instrumentJanus(
		janus({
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
			store: {
				...stores,
				users: {
					...stores.users,
					findUserByLogin: (...args) => {
						if (outage.on) throw new Error('connection refused');
						return find(...args);
					},
				},
			},
			hasher: scryptHasher({ cost: 10 }),
		}),
	);
	return { auth, outage };
}

/** One user type with a second factor, traced, over memory stores. */
export function twoFactor() {
	return instrumentJanus(
		janus({
			user: z.strictObject({ email: z.email() }),
			password: { login: 'email' },
			store: createMemoryStores(),
			hasher: scryptHasher({ cost: 10 }),
			secondFactor: {
				issuer: 'Clinic',
				keys: [{ id: 'k1', key: Buffer.alloc(32, 1).toString('base64') }],
			},
		}),
	);
}

/** The code an authenticator app shows at `ms`: RFC 6238, as the core checks it. */
export function totp(base32: string, ms: number): string {
	const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
	let bits = '';
	for (const char of base32)
		bits += alphabet.indexOf(char).toString(2).padStart(5, '0');
	const key = Buffer.from(
		(bits.match(/.{8}/g) ?? []).map((byte) => Number.parseInt(byte, 2)),
	);
	const counter = Buffer.alloc(8);
	counter.writeBigUInt64BE(BigInt(Math.floor(ms / 30_000)));
	const digest = createHmac('sha1', key).update(counter).digest();
	const offset = (digest[19] as number) & 0x0f;
	return String(
		(digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000,
	).padStart(6, '0');
}

/** The secrets a social flow handles, which no signal may carry. */
export const socialSecrets = {
	accountId: 'google-account-id-that-must-not-leak',
	cause: 'provider-cause-that-must-not-leak',
	returnTo: '/return-to-that-must-not-leak',
	code: 'callback-code-that-must-not-leak',
	hint: 'authorization-host-that-must-not-leak',
};

/**
 * One user type with `google` and `github`, traced, over memory stores. The
 * providers do no HTTP: `google` answers `identity`, `github` always fails
 * with a cause that holds a secret.
 */
export function socialSetup() {
	const answer: { identity: SocialIdentity } = {
		identity: {
			accountId: socialSecrets.accountId,
			email,
			emailVerified: true,
		},
	};
	const google: SocialProvider = {
		authorizationUrl: async (flow) =>
			new URL(
				`https://${socialSecrets.hint}.test/authorize?state=${flow.state}`,
			),
		exchange: async () => answer.identity,
	};
	const github: SocialProvider = {
		authorizationUrl: google.authorizationUrl,
		exchange: async () => {
			throw new Error(socialSecrets.cause);
		},
	};
	const auth = instrumentJanus(
		janus({
			user: z.strictObject({ email: z.email() }),
			password: { login: 'email' },
			store: createMemoryStores(),
			hasher: scryptHasher({ cost: 10 }),
			social: {
				providers: { google, github },
				signUp: (profile) => ({ email: profile.email ?? '' }),
			},
		}),
	);
	return { auth, answer };
}

/** The callback the provider redirects to for a started flow. */
export function callbackOf(url: string): URLSearchParams {
	return new URLSearchParams({
		code: socialSecrets.code,
		state: new URL(url).searchParams.get('state') ?? '',
	});
}

/**
 * One user type with API keys (`sl_`), traced, over memory stores, and a
 * signed-in session to create them from. Only the setup is outside the
 * signals a spec collects.
 */
export async function apiKeysSetup() {
	const auth = instrumentJanus(
		janus({
			user: z.strictObject({ email: z.email() }),
			password: { login: 'email' },
			store: createMemoryStores(),
			hasher: scryptHasher({ cost: 10 }),
			apiKeys: {
				store: createMemoryApiKeys(),
				prefix: 'sl_',
				lifetimes: ['30d'],
			},
		}),
	);
	const { user } = await auth.signUp({ email, password });
	const link = await auth.verifyEmail.send(user);
	await auth.verifyEmail.confirm(link.token);
	const signed = await auth.signIn({ email, password });
	const current = await auth.authenticate({
		authorization: `Bearer ${signed.token}`,
	});
	if (current === null) throw new Error('expected a session');
	return { auth, user, current };
}
